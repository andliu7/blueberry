/**
 * Ask Blueberry at the foot of a guide, and Unit 9's keto-enol pictures
 * (owner, 29 Dec 2026). A ready answer has to be backed by the unit's own
 * questions or by a reaction in the player, a searched word has to find its
 * entry, and the two molecules of a pair have to be drawn at one size.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { U9_POOLS } from "../content/u9";
import { questionsFor } from "../guide/ask";
import { GuideAsk } from "../guide/ask/GuideAsk";
import { findInGlossary } from "../guide/ask/lookup";
import type { Sourced } from "../guide/types";
import { U9_GUIDE } from "../guide/u9Guide";
import { entryTitle, glossaryEntries } from "../glossary/glossaryModel";
import { GLOSSARY_WORDS } from "../glossary/words";
import { findMechanism, playbackFor } from "../sandbox/mechanismQuestion";
import { DEFAULT_PKA_SETTINGS } from "../settings/pka";
import { answer, type AskState } from "../tabs/chat/askModel";

/** Everything a Unit 9 question says when it is answered right. */
const said = (id: string): string =>
  Object.values(U9_POOLS)
    .flat()
    .filter((entry) => entry.id === id)
    .flatMap((entry) => [entry.explanation, ...(entry.item.kind === "mcq" ? entry.item.beat.options.filter((o) => o.id === (entry.item as { beat: { correctOptionId: string } }).beat.correctOptionId).flatMap((o) => [o.text, o.why ?? ""]) : [])])
    .join(" | ");
const holds = (quotes: readonly Sourced[]) => quotes.forEach(({ source, quote }) => expect(said(source), source).toContain(quote));

describe("the ready questions", () => {
  const questions = questionsFor("u9").flatMap((set) => set.questions.map((question) => ({ node: set.node, ...question })));

  it("back every answer with the unit's questions or a reaction in the player", () => {
    expect(questions.map((q) => q.id)).toEqual(expect.arrayContaining(["trace", "two-pictures", "keto-wins", "more-substituted"]));
    for (const q of questions) {
      expect(q.quotes.length > 0 || q.mechanism !== undefined, q.id).toBe(true);
      holds(q.quotes);
      if (q.mechanism !== undefined) expect(findMechanism(q.mechanism), q.id).not.toBeNull();
      if (q.draw !== undefined) expect(U9_GUIDE.examples[q.node]?.draws?.[q.draw], q.id).toBeDefined();
      expect(q.answer, q.id).not.toContain("\u2014");
    }
  });

  it("is right that the acid is given back", () => {
    const steps = findMechanism("enol-acetone-acid")!.steps;
    const hydronium = (state: (typeof steps)[number]["from"]) => state.species.filter((sp) => sp.atoms.some((a) => a.el === "O" && a.charge === 1) && !sp.atoms.some((a) => a.el === "C")).length;
    expect(hydronium(steps[0]!.from)).toBe(1);
    expect(hydronium(steps.at(-1)!.to)).toBe(1);
  });

  it("says it is not a live AI, and a unit with no questions shows nothing", () => {
    const html = (unitId: string) => renderToStaticMarkup(createElement(GuideAsk, { unitId, titleOf: (node: string) => node, drawing: () => null }));
    expect(html("u9")).toContain("This is not a live AI");
    expect(html("u15")).toBe("");
  });
});

describe("looking a word up", () => {
  const entries = glossaryEntries(DEFAULT_PKA_SETTINGS, []);
  const ids = (question: string) => findInGlossary(question, entries).map((entry) => entry.id);

  it("finds every plain word by each way it is typed", () => {
    for (const word of GLOSSARY_WORDS) for (const typed of word.said) expect(ids(typed), typed).toEqual([word.id]);
    expect(ids("What does trace mean?")).toEqual(["word-trace"]);
  });

  it("finds a reagent inside a question, and nothing for a word it does not hold", () => {
    expect(entryTitle(findInGlossary("what does LDA do?", entries)[0]!)).toBe("LDA");
    expect(ids("zzzz")).toEqual([]);
    expect(ids("?")).toEqual([]);
  });

  it("gives the same words in Chat", () => {
    const state: AskState = { streak: 0, todayCounted: false, cardsDue: 0, nextLesson: null, hasCourse: true, xpToday: 0 };
    expect(answer("What does trace mean?", state)).toEqual({ kind: "text", text: GLOSSARY_WORDS[0]!.text });
  });
});

describe("the keto-enol pictures", () => {
  const { panels, draws } = U9_GUIDE.examples["u9-tautomer"]!;

  it("draw the ketone and the enol at one size, with the changed bonds in colour", () => {
    const mols = panels.filter((panel) => panel.kind === "mol");
    expect(mols).toHaveLength(2);
    for (const mol of mols) {
      expect(mol.focus, mol.name).toBeUndefined();
      expect(mol.figure.bonds.some((bond) => bond.hi === true), mol.name).toBe(true);
    }
  });

  it("lead from three carbons to four, then say which enol is more stable", () => {
    const two = draws!.two!;
    expect(two.flatMap((panel) => (panel.kind === "mol" ? [panel.smiles] : panel.kind === "beats" ? [">"] : []))).toEqual(["CC(C)=O", "CCC(C)=O", "CC=C(C)O", ">", "C=C(O)CC"]);
    const bridges = U9_GUIDE.stages.flatMap((stage) => stage.lessons).flatMap((lesson) => lesson.ideas).flatMap((idea) => (idea.bridge === undefined ? [] : [idea.bridge]));
    expect(bridges).toHaveLength(1);
    holds(bridges[0]!.quotes);
  });
});

describe("the mechanism the guide plays", () => {
  const mech = playbackFor(findMechanism("enol-acetone-acid")!);

  it("opens on two drawings of the ketone, which are not a step", () => {
    expect(mech.steps).toHaveLength(2);
    const [first, second] = mech.startForms!;
    expect(first!.species.atoms.every((a) => a.charge === 0)).toBe(true);
    expect(second!.species.atoms.filter((a) => a.charge !== 0).map((a) => [a.el, a.charge])).toEqual([["C", 1], ["O", -1]]);
    expect(mech.startForms!.map((form) => form.contributes)).toEqual(["major", "minor"]);
    expect(mech.startCaption).toContain("nothing has reacted yet");
  });

  it("then has oxygen's lone pair take the H", () => {
    const oxygen = mech.steps[0]!.from.species.flatMap((sp) => (sp.atoms.some((a) => a.el === "C") ? sp.atoms.filter((a) => a.el === "O") : []))[0]!;
    expect(mech.steps[0]!.arrows[0]!.source).toEqual({ lonePair: oxygen.id });
  });
});
