// @vitest-environment jsdom
/**
 * Units 8 and 9 route questions played through the real view (beats/route/RouteQuestion.tsx), 10 Dec 2026
 * (orgo2-dec04, piece units-8-9, round 2). The critic found the four-step ester route never played in a browser and
 * a shorter valid route graded wrong. Here every U8 and U9 route question is played tap by tap in the DOM: the
 * reagent buttons fill the steps, Check grades, and what the student reads is pinned.
 */
import { afterEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { U8_POOLS } from "../content/u8";
import { U9_POOLS } from "../content/u9";
import { RouteQuestion } from "../beats/route/RouteQuestion";
import type { RouteSpec } from "../beats/route/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const specsOf = (pools: Readonly<Record<string, readonly { item: { kind: string } }[]>>): RouteSpec[] =>
  Object.values(pools).flatMap((pool) => pool.flatMap((entry) => (entry.item.kind === "route" ? [(entry.item as unknown as { spec: RouteSpec }).spec] : [])));
const specs = [...specsOf(U8_POOLS as never), ...specsOf(U9_POOLS as never)];
const byId = (id: string) => specs.find((spec) => spec.id === id)!;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function play(spec: RouteSpec, picks: readonly string[]): { text: string; results: { kind: string }[] } {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const results: { kind: string }[] = [];
  act(() => root!.render(createElement(RouteQuestion, { spec, explanation: "why", onResult: (r: { kind: string }) => results.push(r), onContinue: () => undefined })));
  for (const id of picks) {
    const button = host.querySelector<HTMLButtonElement>(`[data-reagent="${id}"]`);
    expect(button, `${spec.id} ${id}`).not.toBeNull();
    act(() => button!.click());
  }
  const check = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Check")!;
  expect(check.disabled, spec.id).toBe(false);
  act(() => check.click());
  return { text: host.textContent ?? "", results };
}

describe("Units 8 and 9 route questions, played in the view", () => {
  it("exist: four in Unit 8 and three in Unit 9", () => {
    expect(specs.map((spec) => spec.id)).toEqual([
      "u8-syn-route-ketone", "u8-syn-route-acid", "u8-syn-route-ester", "u8-syn-route-amide",
      "u9-syn-route-methyl", "u9-syn-route-acetyl", "u9-syn-route-ethyl",
    ]);
  });

  it("marks every accepted route right when tapped in, the taught one as 'Nice'", () => {
    for (const spec of specs) {
      for (const route of spec.solutions) {
        const { text, results } = play(spec, route);
        const taught = route.join(" ") === spec.intended.join(" ");
        expect(results.map((r) => r.kind), `${spec.id} ${route.join(",")}`).toEqual([taught ? "correct" : "correct_alternative_route"]);
        if (taught) expect(text, spec.id).toContain("Nice");
        act(() => root?.unmount());
        host?.remove();
        root = null;
      }
    }
  });

  it("grades the critic's ester route right: NaCN, hot H3O+, then methanol with acid", () => {
    const { text, results } = play(byId("u8-syn-route-ester"), ["nacn", "hydrol", "meoh_h"]);
    expect(results.map((r) => r.kind)).toEqual(["correct"]);
    expect(text).toContain("Nice");
  });

  it("tells a student who starts the ester with the longer Grignard route why, and never calls the chain a ring", () => {
    const { text, results } = play(byId("u8-syn-route-ester"), ["mg", "co2", "h3o"]);
    expect(results.map((r) => r.kind)).toEqual(["valid_not_requested"]);
    expect(text).toContain("from here the target is out of reach");
    expect(text).not.toMatch(/ring/);
  });

  it("stops the 3-ethyl route at a 1,2 Grignard addition and leaves the last step unchecked", () => {
    const { text } = play(byId("u9-syn-route-ethyl"), ["br2", "pyr", "etmgbr", "h3o"]);
    expect(text).toContain("Not checked: it starts from the wrong molecule.");
    expect(text).toContain("from here the target is out of reach");
  });

  it("names LDA when a student reaches for NaOEt to alkylate cyclohexanone", () => {
    const { text } = play(byId("u9-syn-route-methyl"), ["naoet", "mei"]);
    expect(text).toContain("Routes here use LDA.");
  });
});
