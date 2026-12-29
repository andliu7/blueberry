// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?targets=1&store=1"}

/**
 * Reaction rounds on the real drawing screen (design: reaction-rounds-and-daily.md, section 2): the ring that shows
 * unasked and moves on, the round with no help and what brings the Hint back, and what each step reports.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InteractionStore, Point2 } from "@blueberry/interaction";
import { SN2_DEMO_STEP, SN2_FROM_HINTS, SN2_TO_HINTS } from "../demo/sn2Step";
import { TRAINER_SEQUENCES } from "../demo/sequences";
import { findMechanism, promptGivesItAway, questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { hintRung, nextMissingArrow } from "../tabs/trainer/engine/hintLadder";
import { findQuestion, unaidedLessonQuestion, unaidedQuestion, type TrainerQuestion } from "../tabs/trainer/engine/question";
import { TrainerScreen, type TrainerScreenProps } from "../tabs/trainer/engine/TrainerScreen";
import { gradeDrawing } from "../tabs/trainer/grade";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const question: TrainerQuestion = {
  id: "sn2",
  kind: "reaction",
  title: "SN2 at bromomethane",
  steps: [{ step: SN2_DEMO_STEP, fromHints: SN2_FROM_HINTS, toHints: SN2_TO_HINTS, prompt: "Push the electrons.", hint: "At rest." }],
  successLine: "Done.",
  wonPill: "Goal achieved",
};

let mounted: { root: Root; host: HTMLElement } | null = null;
function mount(props: Partial<TrainerScreenProps>) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  mounted = { root, host };
  act(() => root.render(createElement(TrainerScreen, { question, onExit: () => undefined, reducedMotion: true, recordMistakes: false, ...props })));
  return { host, store: window.__pilotStore! };
}
afterEach(() => {
  if (mounted === null) return;
  const { root, host } = mounted;
  act(() => root.unmount());
  host.remove();
  mounted = null;
});

let clock = 0;
const at = (match: Record<string, unknown>): Point2 =>
  window.__pilotTargets!.find((t) => Object.entries(match).every(([k, v]) => (t.target as unknown as Record<string, unknown>)[k] === v))!.centre;
function send(store: InteractionStore, kind: "pointerDown" | "pointerMove" | "pointerUp", point: Point2) {
  clock += 16;
  act(() => void store.dispatch({ kind, pointer: { pointerId: 1, pointerType: "touch", point, timestampMs: clock } }));
}
function drag(store: InteractionStore, from: Point2, to: Point2) {
  send(store, "pointerDown", from);
  send(store, "pointerMove", { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  send(store, "pointerMove", to);
  send(store, "pointerUp", to);
}
const attack = (store: InteractionStore) => drag(store, at({ kind: "lonePair", atomId: "o1" }), at({ kind: "atom", atomId: "c1" }));
const leave = (store: InteractionStore) => drag(store, at({ kind: "bondEndHandle", bondId: "b-cbr", atomId: "br1" }), at({ kind: "atom", atomId: "br1" }));
/** A legal arrow this step does not make: hydroxide's pair onto bromine. */
const wrong = (store: InteractionStore) => drag(store, at({ kind: "lonePair", atomId: "o1" }), at({ kind: "atom", atomId: "br1" }));
const SNAR = TRAINER_SEQUENCES.find((s) => s.title.startsWith("SNAr"))!.id;
const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === label);
const press = (host: HTMLElement, label: string) =>
  act(() => {
    const found = button(host, label);
    if (found === undefined) throw new Error(`no button ${label}: ${[...host.querySelectorAll("button")].map((b) => b.textContent).join(", ")}`);
    found.click();
  });
const ringed = (host: HTMLElement) => [...host.querySelectorAll("[data-coach-atom]")].map((e) => e.getAttribute("data-coach-atom"));

describe("round 1, with the ring", () => {
  it("rings the next start unasked, moves on with each arrow, and the ladder ends on the arrow", () => {
    const onStepTally = vi.fn();
    const { host, store } = mount({ assist: "ring", onStepTally });
    expect(ringed(host)).toEqual(["o1"]);
    press(host, "Show arrow");
    expect(host.querySelector("[data-coach-arrow]")).not.toBeNull();
    // No player to hand over to in a lesson: the chip stops here.
    expect(button(host, "Show arrow")!.disabled).toBe(true);
    attack(store);
    expect(ringed(host).sort()).toEqual(["br1", "c1"]);
    expect(host.querySelector("[data-coach-arrow]")).toBeNull();
    leave(store);
    expect(ringed(host)).toEqual([]);
    press(host, "Check");
    expect(onStepTally.mock.calls).toEqual([[0, { misses: 0, helped: true }]]);
  });
});

describe("round 2, on your own", () => {
  it("shows no ring and no Hint, and a clean win says so", () => {
    const onStepTally = vi.fn();
    const { host, store } = mount({ assist: "none", onStepTally });
    expect(ringed(host)).toEqual([]);
    // Nor the canvas's own pulse on the atom the electrons land on, which a lesson shows outside a round.
    expect(host.querySelector('circle[opacity="0.28"]')).toBeNull();
    expect(button(host, "Hint")).toBeUndefined();
    attack(store);
    leave(store);
    press(host, "Check");
    expect(onStepTally.mock.calls).toEqual([[0, { misses: 0, helped: false }]]);
  });

  it("brings Hint back after two checks that did not pass, and counts misses through a redraw", () => {
    const onStepTally = vi.fn();
    const { host } = mount({ assist: "none", onStepTally });
    // Redraw starts a fresh document, so the store is read each time.
    for (let k = 0; k < 2; k += 1) {
      expect(button(host, "Hint")).toBeUndefined();
      wrong(window.__pilotStore!);
      press(host, "Check");
      press(host, "Got it");
      press(host, "Redraw");
    }
    press(host, "Hint");
    attack(window.__pilotStore!);
    expect(button(host, "Hint")).toBeDefined();
    leave(window.__pilotStore!);
    press(host, "Check");
    expect(onStepTally.mock.calls).toEqual([[0, { misses: 2, helped: true }]]);
  });

  it("an unfinished drawing that is right so far is not a miss", () => {
    const onStepTally = vi.fn();
    const { host, store } = mount({ assist: "none", onStepTally });
    attack(store);
    press(host, "Check");
    press(host, "Got it");
    leave(store);
    press(host, "Check");
    expect(onStepTally.mock.calls).toEqual([[0, { misses: 0, helped: false }]]);
  });
});

it("opening What's left on an unfinished drawing is help, not a miss", () => {
  const onStepTally = vi.fn();
  const { host, store } = mount({ assist: "none", onStepTally });
  attack(store);
  press(host, "Check");
  press(host, "What's left");
  press(host, "Got it");
  leave(store);
  press(host, "Check");
  expect(onStepTally.mock.calls).toEqual([[0, { misses: 0, helped: true }]]);
});

it("a caller that asks for neither sees the screen as it was", () => {
  const { host } = mount({});
  expect(ringed(host)).toEqual([]);
  expect(button(host, "Hint")).toBeUndefined();
  expect(host.textContent).toContain("At rest.");
});

describe("the ring follows the student", () => {
  it("rings the same C-H bond the student's own H is on, for every step with equivalent atoms", () => {
    // Walk each step by always taking an equivalent first arrow, then only the arrows the ladder names. It must win.
    let swapped = 0;
    for (const mech of SANDBOX_MECHANISMS) {
      for (const s of questionFromMechanism(mech).steps) {
        const first = s.step.arrows[0]!;
        if (first.sink.kind !== "betweenAtoms") continue;
        const [x, y] = first.sink.atomIds;
        const target = first.source.kind === "bond" || first.source.kind === "lonePair" ? (first.source.kind === "lonePair" && first.source.atomId === y ? x : y) : y;
        const twins = Object.keys(s.symmetry ?? {}).filter((id) => id !== target && s.symmetry![id] === s.symmetry![target]);
        for (const twin of twins) {
          const drawn = [{ ...first, sink: { kind: "betweenAtoms" as const, atomIds: [target === y ? x : y, twin as typeof x] as const } }];
          if (gradeDrawing(s.step, drawn, s.symmetry).kind !== "incomplete") continue;
          const all = [...drawn] as (typeof first)[];
          for (let guard = 0; guard < 8; guard += 1) {
            const next = nextMissingArrow(s.step, all, s.symmetry);
            if (next === null) break;
            all.push(next);
          }
          expect(gradeDrawing(s.step, all, s.symmetry).kind, `${mech.id} ${twin}`).toBe("correct");
          swapped += 1;
        }
      }
    }
    expect(swapped).toBeGreaterThan(20);
  });

  it("on 2-bromopropane, taking the other CH3's H moves the ring to that CH3", () => {
    const s = questionFromMechanism(findMechanism("e2-2-bromopropane-hydroxide")!).steps[0]!;
    const first = s.step.arrows[0]!;
    if (first.sink.kind !== "betweenAtoms") throw new Error("the base takes an H first");
    const authored = hintRung(2, s.step, [first], s.symmetry)!.atoms;
    const bonds = s.step.from.members.flatMap((m) => m.species.bonds);
    const carbon = authored.find((id) => bonds.filter((b) => b.a === id || b.b === id).length > 1)!;
    const h = authored.find((id) => id !== carbon)!;
    const twin = Object.keys(s.symmetry!).find((id) => s.symmetry![id] === s.symmetry![h] && !bonds.some((b) => (b.a === id && b.b === carbon) || (b.b === id && b.a === carbon)))!;
    const swapped = { ...first, sink: { ...first.sink, atomIds: first.sink.atomIds.map((id) => (id === h ? twin : id)) as unknown as typeof first.sink.atomIds } };
    const next = hintRung(2, s.step, [swapped], s.symmetry)!.atoms;
    expect(next).toContain(twin);
    expect(next).not.toContain(carbon);
  });
});

describe("the words in a round with no help", () => {
  it("a lesson's lines step aside for the task and the reaction's name", () => {
    const one = unaidedLessonQuestion(findQuestion({ kind: "reaction", id: "sn2" })!).steps[0]!;
    expect([one.prompt, one.hint]).toEqual(["Draw every arrow.", "Sₙ2 at bromomethane"]);
    const many = unaidedLessonQuestion(findQuestion({ kind: "sequence", id: SNAR })!);
    expect(many.steps.map((s) => s.prompt)).toEqual(["Step 1 · Draw every arrow for this step.", "Step 2 · Draw every arrow for this step."]);
    expect(many.steps[0]!.hint).toBe("SNAr");
  });

  it("the sandbox keeps its questions, except the few that name the atom doing the work", () => {
    const changed = SANDBOX_MECHANISMS.flatMap((m) => m.steps.filter((s) => s.prompt !== undefined && promptGivesItAway(s.prompt)).map((s) => s.prompt!));
    expect(new Set(changed)).toEqual(
      new Set([
        "Step 2 · Nitrogen helps water leave. Which two pairs move?",
        "Step 8 · Nitrogen helps water leave. Which two pairs move?",
        "Step 2 · Oxygen helps chlorine leave. Which two pairs move?",
        "Step 6 · Water takes the H on nitrogen. Where do the N-H pair and the N=O pi pair go?",
        "Step 1 · One end carbon takes an H. How does the diene react with HBr?",
        "Step 1 · N(CH₃)₂ pushes electrons into its ring. How does that ring react with the diazonium ion?",
      ]),
    );
    const kept = questionFromMechanism(findMechanism("sn2-bromomethane-hydroxide")!);
    expect(unaidedQuestion(kept, promptGivesItAway).steps[0]!.prompt).toBe(kept.steps[0]!.prompt);
  });
});
