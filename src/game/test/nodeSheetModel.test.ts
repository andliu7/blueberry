/**
 * The node sheet's model: which card is pressable, and what the words are.
 *
 * What matters here is the availability MATRIX (queued beats locked in the
 * copy, the Challenge exists only on a finished lesson) and the voice contract from
 * CLAUDE.md's feedback section: a coach on the student's side, no scolding
 * constructions, no rhetorical questions. The matrix runs over every state
 * and kind rather than a couple of hand picked cells, because the cell nobody
 * wrote is the one a student finds.
 */

import { describe, expect, it } from "vitest";
import {
  HUMAN_GATE_MARK,
  nodeSheetModel,
  type SheetNode,
  type SheetNodeKind,
  type SheetNodeState,
} from "../pathway-sheet/nodeSheetModel";

const KINDS: readonly SheetNodeKind[] = ["spine", "branch", "gate", "boss"];
const STATES: readonly SheetNodeState[] = ["done", "current", "open", "review", "locked"];

function node(over: Partial<SheetNode> = {}): SheetNode {
  return {
    id: "u3-nitration",
    kind: "spine",
    state: "current",
    title: "Nitration",
    blurb: "HNO₃/H₂SO₄, electrophile NO₂⁺.",
    practiceHref: "#/lesson/u3-nitration",
    ...over,
  };
}

describe("practice availability", () => {
  it("is pressable in every unlocked state with content", () => {
    for (const state of ["done", "current", "open", "review"] as const) {
      const model = nodeSheetModel(node({ state }));
      expect(model.practice.enabled, state).toBe(true);
      expect(model.practice.note, state).toBe("");
    }
  });

  it("is not pressable when locked, and the note names the unit gate", () => {
    const model = nodeSheetModel(node({ state: "locked" }));
    expect(model.practice.enabled).toBe(false);
    expect(model.practice.note).toContain("unit before");
  });

  it("a queued node is described as being written, never as failed progress", () => {
    // The authoring queue is our problem, not the student's: the copy must
    // say the content is coming, and must not mention locks or units at all.
    for (const state of STATES) {
      const model = nodeSheetModel(node({ state, practiceHref: null }));
      expect(model.practice.enabled, state).toBe(false);
      expect(model.practice.note.toLowerCase(), state).toContain("not written");
      expect(model.practice.note.toLowerCase(), state).not.toContain("lock");
      expect(model.practice.note.toLowerCase(), state).not.toContain("unit");
    }
  });
});

// CHANGED 28 Dec 2026 (owner): the Challenge does not exist on screen until the
// lesson is finished, so an open lesson has no resting card and no reason to word.
describe("challenge availability", () => {
  it("exists only after a first clear", () => {
    for (const state of STATES) {
      expect(nodeSheetModel(node({ state })).offersChallenge, state).toBe(state === "done" || state === "review");
    }
  });

  it("never exists on a node with no Challenge run, or with nothing written", () => {
    for (const state of STATES) {
      expect(nodeSheetModel(node({ state, noChallenge: true })).offersChallenge, state).toBe(false);
      expect(nodeSheetModel(node({ state, practiceHref: null })).offersChallenge, state).toBe(false);
    }
  });
});

describe("the cleared flag and the labels", () => {
  it("marks done and review as cleared, nothing else", () => {
    for (const state of STATES) {
      expect(nodeSheetModel(node({ state })).cleared, state).toBe(state === "done" || state === "review");
    }
  });

  it("names the node in the dialog's label", () => {
    const model = nodeSheetModel(node());
    expect(model.label).toContain("Nitration");
  });

  it("gives each kind its own label", () => {
    const labels = new Set(KINDS.map((kind) => nodeSheetModel(node({ kind })).kindLabel));
    expect(labels.size).toBe(KINDS.length);
  });
});

describe("the voice", () => {
  it("no scolding, no rhetorical questions, anywhere the matrix can reach", () => {
    for (const kind of KINDS) {
      for (const state of STATES) {
        for (const practiceHref of ["#/lesson/x", null]) {
          const model = nodeSheetModel(node({ kind, state, practiceHref, gold: false }));
          const copy = [model.practice.note, model.goldLine ?? "", model.kindLabel, model.label].join(" ");
          expect(copy, `${kind}/${state}`).not.toContain("?");
          expect(copy.toLowerCase(), `${kind}/${state}`).not.toContain("you should");
          expect(copy.toLowerCase(), `${kind}/${state}`).not.toContain("you failed");
        }
      }
    }
  });

  it("the human gate mark carries no em dash, per CLAUDE.md", () => {
    expect(HUMAN_GATE_MARK).not.toMatch(/\u2014/);
  });
});
