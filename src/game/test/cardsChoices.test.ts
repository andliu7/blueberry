// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?flags="}
/**
 * UI round 2 Dec 2026, cards lane: the judges' list for the Cards set page
 * (gauntlet 3, piece G) and the reaction drill (piece F).
 *
 *   1. Choose draws a structure card's options, and never offers its start.
 *   2. Every wrong option carries a one-line why from the card's data.
 *   3. The round end cannot say "0%" beside "6 of 6 right".
 *   4. The drill's "Open in Sandbox" link names only the drill's own reaction.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { REACTIONS } from "../../data/reactions";
import { hydrate } from "../cards/drill/drill";
import { Result } from "../cards/drill/DrillScreen";
import { namesReagent, sandboxPairFor } from "../cards/drill/sandboxLink";
import type { DrillItem, DrillUnitData } from "../cards/drill/types";
import { reactionCardFromStaged } from "../cards/reactionCard";
import { cardFromSeed, type SectionCardSeed } from "../cards/sections/sectionDecks";
import type { DeckSnapshot } from "../cards/types";
import { EMPTY_DECKS } from "../cards/types";
import { questionCardFromDraft } from "../cards/ui/composer";
import { PREDICT_DISTRACTORS } from "../cards/predictDistractors.generated";
import { REACTION_TABLE } from "../sandbox/reactions.generated";
import { captionLine, choicesFor, isStructureCard, missReason, questionStem, type ChoiceContext, type SectionSmiles } from "../tabs/cards/choiceModel";
import { ladderPercent, type LearnProgress } from "../tabs/cards/learnModel";
import { LearnMode } from "../tabs/cards/LearnMode";
import { isSetPage, isStudying } from "../tabs/cards/CardsTab";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const AT = new Date("2026-12-02T10:00:00");
const CTX: ChoiceContext = { reactions: REACTIONS };
const REACTION_CARDS = REACTIONS.map((r) => reactionCardFromStaged(r, AT));

/** The banned shapes from TEXT-RULES: em dash, semicolon, and over 20 words. */
function textRuleProblems(line: string): string | null {
  if (line.includes("—")) return "em dash";
  if (line.includes(";")) return "semicolon";
  if (line.split(/\s+/).length > 20) return "over 20 words";
  return null;
}

describe("Choose draws a structure and never offers the start", () => {
  it("every registry reaction card with art is asked over drawings", () => {
    for (const card of REACTION_CARDS) {
      if (!isStructureCard(card, REACTIONS)) continue;
      const set = choicesFor(card, REACTION_CARDS.slice(0, 6), "definition", "t", CTX);
      expect(set, card.id).not.toBeNull();
      expect(set!.kind, card.id).toBe("drawn");
      expect(set!.options.filter((o) => o.correct), card.id).toHaveLength(1);
      for (const option of set!.options) expect(option.light ?? option.dark, `${card.id} ${option.key}`).toBeDefined();
    }
  });

  it("no option on a registry reaction card is one of its own starting materials", () => {
    const bySmiles = new Map(REACTIONS.map((r) => [r.id, r.product]));
    for (const card of REACTION_CARDS) {
      const row = REACTIONS.find((r) => card.source.kind === "reaction" && r.id === card.source.reactionId)!;
      const set = choicesFor(card, REACTION_CARDS, "definition", "t", CTX);
      if (set === null) continue;
      for (const option of set.options.filter((o) => !o.correct)) {
        // A predict option's key is its SMILES; a sibling's key is its reaction id.
        const smiles = bySmiles.get(option.key) ?? option.key;
        expect(row.reactants, `${card.id} offers ${option.label}`).not.toContain(smiles);
        expect(smiles, card.id).not.toBe(row.product);
      }
    }
  });

  it("drops a distractor that is the starting material, even when the RDKit set holds one", () => {
    const row = REACTIONS.find((r) => (PREDICT_DISTRACTORS[r.id]?.length ?? 0) >= 2)!;
    const card = reactionCardFromStaged(row, AT);
    const real = PREDICT_DISTRACTORS[row.id]!;
    const start = { ...real[0]!, smiles: row.reactants[0]!, caption: "The start, unchanged" };
    const set = choicesFor(card, [card], "definition", "t", { reactions: REACTIONS, distractors: { [row.id]: [start, ...real] } })!;
    expect(set.kind).toBe("drawn");
    expect(set.options.map((o) => o.key)).not.toContain(row.reactants[0]);
    expect(set.options.map((o) => o.label)).not.toContain("The start, unchanged");
  });

  it("a Unit 3 section card is asked over drawings, without its own start (the sigma complex case)", async () => {
    const { SECTION_CARDS } = (await import("../cards/sections/u3.generated")) as { SECTION_CARDS: readonly SectionCardSeed[] };
    const seeds = SECTION_CARDS.filter((s) => s.lesson === "u3-arenium" || s.fig !== undefined).slice(0, 20);
    const cards = seeds.map(cardFromSeed);
    const smiles = new Map<string, SectionSmiles>(seeds.map((s) => [s.id, { reactants: s.reactants ?? [], products: s.products ?? [] }]));
    const ctx: ChoiceContext = { reactions: REACTIONS, sectionSmiles: smiles };
    const second = cards.find((c) => c.id === "sec:u3-arenium:rx1")!;
    expect(second).toBeDefined();
    for (let i = 0; i < 12; i++) {
      const set = choicesFor(second, cards, "definition", `i${i}`, ctx);
      expect(set).not.toBeNull();
      expect(set!.kind).toBe("figure");
      expect(set!.options.map((o) => o.label)).not.toContain("Sigma complex");
      for (const option of set!.options) expect(option.figureCard).toBeDefined();
    }
    // The first card (benzene to sigma complex) never offers bromobenzene, the
    // next step its own Br₂, FeBr₃ go on to make (verifier, 2 Dec).
    const first = cards.find((c) => c.id === "sec:u3-arenium:rx0")!;
    for (let i = 0; i < 12; i++) {
      const set = choicesFor(first, cards, "definition", `f${i}`, ctx);
      expect(set?.options.map((o) => o.label) ?? []).not.toContain("Bromobenzene");
    }
    // Before the SMILES load there are no options at all, never a list of names.
    expect(choicesFor(second, cards, "definition", "x", CTX)).toBeNull();
  });

  it("no section card in any unit is offered a product that is its own start", async () => {
    let checked = 0;
    for (const unit of ["u0", "u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8", "u9", "u10"]) {
      const { SECTION_CARDS } = (await import(`../cards/sections/${unit}.generated.ts`)) as { SECTION_CARDS: readonly SectionCardSeed[] };
      const figured = SECTION_CARDS.filter((s) => s.fig !== undefined);
      const smiles = new Map<string, SectionSmiles>(figured.map((s) => [s.id, { reactants: s.reactants ?? [], products: s.products ?? [] }]));
      const cards = figured.map(cardFromSeed);
      for (const card of cards.slice(0, 40)) {
        const set = choicesFor(card, cards.slice(0, 40), "definition", "u", { reactions: REACTIONS, sectionSmiles: smiles });
        if (set === null) continue;
        const own = smiles.get(card.id)!;
        for (const option of set.options.filter((o) => !o.correct)) {
          const theirs = smiles.get(option.key)!;
          for (const s of theirs.products) expect(own.reactants, `${card.id} offers ${option.label}`).not.toContain(s);
          // Nor the next step of its own chain, which its reagents go on to make.
          for (const s of theirs.reactants) expect(own.products, `${card.id} offers the next step ${option.label}`).not.toContain(s);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("a word card draws its wrong answers from word cards, not from product names", () => {
    const words = [
      questionCardFromDraft({ front: "Zaitsev product", back: "more substituted alkene", why: "" }, AT),
      questionCardFromDraft({ front: "Hofmann product", back: "less substituted alkene", why: "" }, new Date(AT.getTime() + 1)),
    ];
    const deck = [...words, ...REACTION_CARDS.slice(0, 6)];
    const set = choicesFor(words[0]!, deck, "definition", "w", CTX)!;
    expect(set.kind).toBe("text");
    const productNames = new Set(REACTION_CARDS.slice(0, 6).map((c) => c.back));
    for (const option of set.options) expect(productNames.has(option.label)).toBe(false);
  });
});

describe("a wrong answer says why, in one line", () => {
  it("every wrong option carries a why that follows the text rules", async () => {
    const lines: string[] = [];
    for (const card of REACTION_CARDS) {
      const set = choicesFor(card, REACTION_CARDS, "definition", "y", CTX);
      for (const option of set?.options ?? []) {
        if (option.correct) expect(option.why).toBeNull();
        else lines.push(option.why!);
      }
    }
    const { SECTION_CARDS } = (await import("../cards/sections/u3.generated")) as { SECTION_CARDS: readonly SectionCardSeed[] };
    const cards = SECTION_CARDS.slice(0, 20).map(cardFromSeed);
    const smiles = new Map<string, SectionSmiles>(SECTION_CARDS.map((s) => [s.id, { reactants: s.reactants ?? [], products: s.products ?? [] }]));
    for (const card of cards) {
      for (const option of choicesFor(card, cards, "definition", "y", { reactions: REACTIONS, sectionSmiles: smiles })?.options ?? []) {
        if (!option.correct) lines.push(option.why!);
      }
    }
    expect(lines.length).toBeGreaterThan(40);
    for (const line of lines) {
      expect(line.length, line).toBeGreaterThan(8);
      expect(textRuleProblems(line), line).toBeNull();
    }
  });

  it("words captions and stems the way the tray reads them", () => {
    expect(captionLine("One oxidation too far")).toBe("That is one oxidation too far.");
    expect(captionLine("What Aldol condensation gives")).toBe("That is what Aldol condensation gives.");
    expect(captionLine("Br2 added across a double bond instead")).toBe("That is Br2 added across a double bond instead.");
    expect(questionStem("Benzene, with Br₂, FeBr₃: what forms?")).toBe("Benzene, with Br₂, FeBr₃");
  });

  it("a Write miss names the reaction a registry card runs, from the card's own data", () => {
    const card = REACTION_CARDS.find((c) => c.reaction?.name !== undefined)!;
    expect(missReason(card, false)).toBe(`These reagents run ${card.reaction!.name}.`);
    const plain = questionCardFromDraft({ front: "Q", back: "A", why: "" }, AT);
    expect(missReason(plain, false)).toBeNull();
  });
});

describe("the round end agrees with itself", () => {
  it("the ring counts rungs climbed, so a perfect first round is not 0%", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    const fresh: LearnProgress = Object.fromEntries(ids.map((id) => [id, { cardId: id, rung: "flash" as const, gotIt: false, misses: 0 }]));
    expect(ladderPercent(ids, fresh, () => true)).toBe(0);
    const after: LearnProgress = Object.fromEntries(ids.map((id) => [id, { cardId: id, rung: "pick" as const, gotIt: false, misses: 0 }]));
    expect(ladderPercent(ids, after, () => true)).toBe(33);
    const got: LearnProgress = Object.fromEntries(ids.map((id) => [id, { cardId: id, rung: "write" as const, gotIt: true, misses: 0 }]));
    expect(ladderPercent(ids, got, () => true)).toBe(100);
    // A card with no Choose rung has two steps: one climbed is half.
    expect(ladderPercent(["a"], { a: { cardId: "a", rung: "write", gotIt: false, misses: 0 } }, () => false)).toBe(50);
  });

  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    host = null;
    root = null;
    localStorage.clear();
  });

  it("six right on a new deck reads 6 of 6 right, with the ring off zero and no Still learning", () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const deck = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"].map((w, i) => questionCardFromDraft({ front: `Q ${w}`, back: `A ${w}`, why: "" }, new Date(AT.getTime() + i)));
    const snapshot: DeckSnapshot = { ...EMPTY_DECKS, cards: Object.fromEntries(deck.map((c) => [c.id, c])), decks: { d: { id: "d", title: "d", kind: "personal", cardIds: deck.map((c) => c.id) } } };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        createElement(LearnMode, {
          deckId: "round-end",
          cards: deck,
          deckCards: deck,
          snapshot,
          answerWith: "definition",
          scopeLabel: "All cards",
          reducedMotion: true,
          onGotIt: () => {},
          onPractice: () => {},
        }),
      ),
    );
    const press = (text: string) => act(() => [...host!.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
    for (let i = 0; i < 6; i++) {
      press("Show answer");
      press("I knew it");
    }
    const text = host.textContent ?? "";
    expect(text).toContain("Round 1: 6 of 6 right.");
    expect(text).toContain("Moved up a step 6");
    expect(text).not.toContain("Still learning");
    expect(host.querySelector(".ct-lring__num")!.textContent).toBe("33%");
    expect(text).not.toContain("0%Got");
  });
});

describe("the bottom bar and header step back while studying", () => {
  it("study modes and the drill are full screen, the set page and the shelf are not", () => {
    expect(isStudying(["deck", "deck-starter", "learn"])).toBe(true);
    expect(isStudying(["deck", "deck-starter", "test"])).toBe(true);
    expect(isStudying(["deck", "deck-starter", "flashcards"])).toBe(false);
    expect(isStudying(["deck", "deck-starter"])).toBe(false);
    expect(isStudying(["section", "u3", "1", "learn"])).toBe(true);
    expect(isStudying(["section", "u3", "1"])).toBe(false);
    expect(isStudying(["drill", "u7"])).toBe(true);
    expect(isStudying([])).toBe(false);
  });

  it("every page of one set lets the phone header scroll off, the shelf keeps it", () => {
    expect(isSetPage(["deck", "deck-starter"])).toBe(true);
    expect(isSetPage(["deck", "deck-starter", "flashcards"])).toBe(true);
    expect(isSetPage(["deck", "deck-starter", "learn"])).toBe(true);
    expect(isSetPage(["section", "u3", "1"])).toBe(true);
    expect(isSetPage(["drill", "u7"])).toBe(true);
    expect(isSetPage([])).toBe(false);
    expect(isSetPage(["new"])).toBe(false);
    expect(isSetPage(["revisit"])).toBe(false);
  });

  it("the stylesheet zeroes the bar's height under a study screen and unsticks the phone header on a set", () => {
    const css = readFileSync(resolve(__dirname, "../tabs/cards/cardsTab.css"), "utf8");
    expect(css).toMatch(/\.ct-study\s*\{\s*--tabbar-height:\s*0px;/);
    expect(css).toMatch(/body:has\(\.ct-setpage\) \[data-app-header\] \{ position: static; \}/);
  });
});

describe("Open in Sandbox, only for the drill's own reaction", () => {
  const units = new Map<string, ReturnType<typeof hydrate>>();
  beforeAll(async () => {
    for (const u of ["u0", "u1", "u7", "u12"]) {
      const mod = (await import(`../cards/drill/${u}.generated.ts`)) as { DRILL: DrillUnitData };
      units.set(u, hydrate(mod.DRILL));
    }
  });

  it("reads a reagent only as a whole name over the arrow", () => {
    expect(namesReagent(["1. CH₃MgBr, THF", "2. H₃O⁺"], "CH₃MgBr")).toBe(true);
    expect(namesReagent(["1. CH₃CH₂MgBr, THF"], "CH₃MgBr")).toBe(false);
    expect(namesReagent(["NaOCH₃, heat"], "NaOH")).toBe(false);
    expect(namesReagent(["H₂O, H₂SO₄"], "H₂O, H₂SO₄")).toBe(true);
  });

  it("every link it makes is the same substrate, the same bottle and the same main product", () => {
    const species = new Map(REACTION_TABLE.species.map((s) => [s.id, s]));
    let linked = 0;
    for (const unit of units.values()) {
      for (const item of unit.items) {
        const pair = sandboxPairFor(item, REACTION_TABLE);
        if (pair === null) continue;
        linked += 1;
        const row = REACTION_TABLE.pairs.find((p) => p.id === pair)!;
        const substrate = REACTION_TABLE.substrates.find((s) => s.id === row.substrate)!;
        expect(substrate.smiles, item.id).toBe(item.substrate.smiles);
        const made = row.outcomes.filter((o) => o.main).flatMap((o) => o.products.map((p) => species.get(p.species)!.inchi));
        expect(item.products.some((p) => made.includes(p.inchi)), item.id).toBe(true);
        expect(pair).toMatch(/^[^~]+~[^~]+$/);
      }
    }
    expect(linked).toBeGreaterThanOrEqual(20);
  });

  it("E2 with methoxide opens methoxide, and LiAlH₄ gets no link (the sandbox only has NaBH₄)", () => {
    const e2 = units.get("u0")!.items.find((i) => i.family === "sandbox:e2" && sandboxPairFor(i, REACTION_TABLE) !== null)!;
    expect(sandboxPairFor(e2, REACTION_TABLE)).toMatch(/~methoxide$/);
    for (const item of units.get("u7")!.items.filter((i) => i.family === "lialh4-reduction")) expect(sandboxPairFor(item, REACTION_TABLE)).toBeNull();
  });

  it("the result card shows the link with a pair and hides it without one", () => {
    const item = units.get("u0")!.items.find((i) => sandboxPairFor(i, REACTION_TABLE) !== null) as DrillItem;
    const pair = sandboxPairFor(item, REACTION_TABLE)!;
    const props = { item, answered: { verdict: "right" as const, picked: null, gaveUp: false }, options: [], saved: false, canSave: false, onSave: () => {} };
    const withLink = renderToStaticMarkup(createElement(Result, { ...props, sandboxPair: pair }));
    expect(withLink).toContain("Open in Sandbox");
    expect(withLink).toContain(`href="#/app/sandbox/react/${pair}"`);
    expect(renderToStaticMarkup(createElement(Result, { ...props, sandboxPair: null }))).not.toContain("Open in Sandbox");
  });
});
