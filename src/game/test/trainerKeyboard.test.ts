// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?store=1"}

/**
 * Drawing an arrow with no mouse (29 Dec 2026). First on the real screen: keys in, an arrow out, and the words a
 * screen reader gets. Then over every reaction in the Sandbox: the keyboard's stops can draw every step's own answer,
 * and no two stops of a step sound the same.
 */

import { afterEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createInteractionStore, createMechanismDraft, currentDraft } from "@blueberry/interaction";
import type { MechanismStep } from "@blueberry/chem-core";
import { SN2_DEMO_STEP, SN2_FROM_HINTS, SN2_TO_HINTS } from "../demo/sn2Step";
import type { LayoutHints } from "../render/layout/layout";
import { layoutState } from "../render/layout/layout";
import { buildStepScene } from "../render/layout/stepScene";
import { questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { arrowKey, gradeDrawing } from "../tabs/trainer/grade";
import { canvasStops, canvasWords, jumpTo } from "../tabs/trainer/engine/canvasStops";
import { annotateScene, sceneTargets } from "../tabs/trainer/engine/screenLayout";
import { TrainerScreen } from "../tabs/trainer/engine/TrainerScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host.remove();
});

function mount(extra: object = {}): void {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const question = {
    id: "sn2", kind: "reaction" as const, title: "SN2", successLine: "Done.", wonPill: "Goal achieved",
    steps: [{ step: SN2_DEMO_STEP, fromHints: SN2_FROM_HINTS, toHints: SN2_TO_HINTS, prompt: "Push the electrons.", hint: "HO⁻" }],
  };
  act(() => root!.render(createElement(TrainerScreen, { question, onExit: () => undefined, reducedMotion: true, ...extra })));
}
const stops = () => [...host.querySelectorAll<SVGGElement>("[data-stop]")];
const said = () => host.querySelector("[data-canvas-said]")!.textContent!;
const key = (name: string, init: KeyboardEventInit = {}) =>
  act(() => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })));
/** Walk with the arrow keys, as a person would, until the stop's own words match. */
const walkTo = (words: RegExp) => {
  for (let i = 0; i <= stops().length; i += 1) {
    if (words.test(document.activeElement?.getAttribute("aria-label") ?? "")) return;
    key("ArrowRight");
  }
  throw new Error(`no stop says ${words}`);
};
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;

describe("one arrow, no mouse", () => {
  it("draws the whole SN2 with keys, says each part, and Check marks it right", () => {
    mount();
    expect(stops().filter((s) => s.getAttribute("tabindex") === "0")).toHaveLength(1);
    act(() => stops()[0]!.focus());
    walkTo(/^Lone pair on oxygen/);
    key("Enter");
    expect(said()).toMatch(/^Picked up/);
    expect(document.activeElement!.getAttribute("aria-label")).toMatch(/^Holding lone pair on oxygen/);
    walkTo(/^Carbon, .*3 hydrogens.*bonded to bromine/);
    key("Enter");
    expect(said()).toMatch(/^Arrow drawn from a lone pair on oxygen, to a new bond between (carbon and oxygen|oxygen and carbon)\. 1 arrow drawn\.$/);
    walkTo(/bond, carbon to bromine|bond, bromine to carbon/);
    key(" ");
    walkTo(/^Bromine/);
    key("Enter");
    expect(said()).toContain("2 arrows drawn");
    act(() => button("Check").click());
    expect(host.querySelector("[data-answer-sheet]")!.getAttribute("data-answer-sheet")).toBe("good");
  });

  it("Escape lets go, a held key does not drop what it picked up, and an atom says why it has nothing to give", () => {
    mount();
    act(() => stops()[0]!.focus());
    walkTo(/^Lone pair/);
    key("Enter");
    key("Enter", { repeat: true });
    expect(document.activeElement!.getAttribute("aria-label")).toMatch(/^Holding/);
    key("Escape");
    expect(said()).toBe("Let go.");
    expect(document.activeElement!.getAttribute("aria-label")).toMatch(/^Lone pair/);
    walkTo(/^Carbon/);
    key("Enter");
    expect(said()).toMatch(/^Nothing to pick up/);
    expect(document.activeElement!.getAttribute("aria-disabled")).toBe("true");
  });

  it("names what the hint has a ring round, on the hint line and on the stop", () => {
    mount({ assist: "ring", skeletal: true });
    expect(host.querySelector('[role="status"]')!.textContent).toMatch(/ringed atom\. It is oxygen\.$/);
    const ringed = () => stops().map((s) => s.getAttribute("aria-label")!).filter((l) => l.includes("ringed"));
    expect(ringed().every((l) => /^(Oxygen|Lone pair on oxygen)/.test(l)) && ringed().length === 4).toBe(true);
    act(() => stops()[0]!.focus());
    walkTo(/^Lone pair on oxygen/);
    key("Enter");
    walkTo(/^Carbon, /);
    key("Enter");
    expect(ringed().length).toBeGreaterThan(0);
    expect(ringed().every((l) => /^Single bond, (carbon to bromine|bromine to carbon), ringed/.test(l))).toBe(true);
  });

  it("keeps Tab on the screen, both ways, and Escape puts a miss away", () => {
    mount({ instant: true });
    const screen = host.querySelector<HTMLElement>("[data-pilot-screen]")!;
    expect(document.activeElement).toBe(screen);
    expect(screen.getAttribute("aria-modal")).toBe("true");
    act(() => stops()[0]!.focus());
    walkTo(/^Lone pair on oxygen/);
    key("Enter");
    walkTo(/^Bromine/);
    key("Enter");
    const check = button("Check my arrows");
    act(() => { check.focus(); check.click(); });
    expect(host.querySelector("[data-answer-sheet]")).not.toBeNull();
    key("Tab");
    expect(document.activeElement!.getAttribute("aria-label")).toBe("Leave this stage");
    key("Tab", { shiftKey: true });
    expect(document.activeElement!.textContent).toBe("Got it");
    key("Escape");
    expect(host.querySelector("[data-answer-sheet]")).toBeNull();
    // Back on the drawing, where they left it, from Got it and from a button that goes away with the sheet.
    expect(document.activeElement!.getAttribute("aria-label")).toMatch(/^Bromine/);
    act(() => { button("Check my arrows").click(); });
    act(() => host.querySelector<HTMLElement>("[data-sheet-undo]")!.focus());
    key("Escape");
    expect(document.activeElement!.getAttribute("aria-label")).toMatch(/^Bromine/);
  });

  it("a letter jumps to its element, bonds and all, and says when there is none", () => {
    mount();
    act(() => stops()[0]!.focus());
    const heard = (letter: string) => { key(letter); return document.activeElement!.getAttribute("aria-label")!; };
    expect(heard("b")).toMatch(/bond, (carbon to bromine|bromine to carbon)/);
    expect(heard("B")).toMatch(/bromine/i);
    expect(heard("c")).toMatch(/^Carbon/);
    expect(heard("o")).toMatch(/oxygen/i);
    expect(heard("z")).toMatch(/oxygen/i);
    expect(said()).toBe("Nothing here starts with Z.");
    const at = document.activeElement;
    key("b", { ctrlKey: true });
    expect(document.activeElement).toBe(at);
  });

  it("a screen reader's own click works the same as Enter", () => {
    mount();
    act(() => void stops().find((s) => s.getAttribute("aria-label")!.startsWith("Lone pair"))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(said()).toMatch(/^Picked up/);
  });
});

interface Drawable { readonly id: string; readonly step: MechanismStep; readonly fromHints: LayoutHints; readonly toHints: LayoutHints; readonly symmetry?: Readonly<Record<string, number>> }
const ALL: readonly Drawable[] = SANDBOX_MECHANISMS.flatMap((m) =>
  questionFromMechanism(m).steps.flatMap((s, i) => [
    { id: `${m.id} step ${i + 1}`, ...s },
    ...(s.fork?.routes ?? []).map((r) => ({ ...r, id: `${m.id} step ${i + 1} ${r.id}` })),
  ]),
);

describe("every reaction in the Sandbox", () => {
  it("can be drawn from the keyboard's stops, and every stop sounds different", () => {
    host = document.body.appendChild(document.createElement("div"));
    const wrong: string[] = [];
    for (const { id, step, fromHints, toHints, symmetry } of ALL) {
      const scene = buildStepScene(step, layoutState(step.from, fromHints), layoutState(step.to, toHints));
      const annotations = annotateScene(scene, "from", true);
      const pairs = [...annotations].filter(([, a]) => a.lonePairs.length > 0).map(([a]) => a);
      const words = canvasWords(step, scene);
      const store = createInteractionStore({ initialDraft: createMechanismDraft(step.from), environment: { hitTester: { hitTest: () => ({ primary: { kind: "empty", point: { x: 0, y: 0 } }, candidates: [], margin: 0 }) } } });
      const draft = () => {
        const d = currentDraft(store.getSnapshot());
        if (d.shape !== "mechanism") throw new Error("shape");
        return d;
      };
      const now = () => {
        const armed = draft().armed;
        const atom = armed !== null && (armed.target.kind === "lonePair" || armed.target.kind === "bondEndHandle") ? armed.target.atomId : null;
        return canvasStops(words, sceneTargets(step, scene, annotations, pairs, atom), armed);
      };
      const select = (stop: ReturnType<typeof now>[number]) => store.dispatch({ kind: "command", command: { kind: "selectTarget", target: stop.target } });
      // Letters reach every element that is there.
      for (const a of step.from.members.flatMap((m) => m.species.atoms)) if (jumpTo(now(), 0, words.name(a.id).charAt(0)) < 0) wrong.push(`${id}: no key for ${a.element}`);
      const labels = now().map((s) => s.label);
      if (new Set(labels).size !== labels.length) wrong.push(`${id}: two stops sound the same`);
      for (const arrow of step.arrows) {
        const count = draft().arrows.length;
        const drawn = now().filter((s) => (arrow.source.kind === "bond" ? s.target.kind === "bondEndHandle" && s.target.bondId === arrow.source.bondId : s.target.kind === "lonePair" && s.target.atomId === arrow.source.atomId)).some((source) => {
          select(source);
          for (const sink of now().filter((s) => !s.held)) {
            select(sink);
            const last = draft().arrows[count];
            if (last === undefined) continue;
            if (arrowKey(last) === arrowKey(arrow)) return true;
            store.dispatch({ kind: "command", command: { kind: "undo" } });
          }
          store.dispatch({ kind: "command", command: { kind: "clearSelection" } });
          return false;
        });
        if (!drawn) wrong.push(`${id}: ${arrowKey(arrow)}`);
      }
      if (gradeDrawing(step, draft().arrows, symmetry).kind !== "correct") wrong.push(`${id}: not graded right`);
    }
    expect(ALL.length).toBeGreaterThan(50);
    expect(wrong).toEqual([]);
  }, 120_000);
});
