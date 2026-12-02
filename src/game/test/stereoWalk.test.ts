/**
 * The stereocenter walk question (piece C, 30 Nov 2026): the state machine,
 * the pool, and its place in the lesson template.
 *
 * Every chemical value here was printed by RDKit (scripts/gen_stereo_set.py
 * into stereoSet.generated.ts) and copied in, the same way stereoCore.test.ts
 * pins the core. Atom numbers follow each SMILES.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { STEREO_WALK_POOLS, STEREO_WALK_SAMPLES } from "../content/stereo/pool";
import { cipLabel, priorities, splitSphere, sphereSteps, stereoMolecule, stereocenters, verdict } from "../sandbox/stereo";
import {
  initialWalk,
  knownRanks,
  memberFor,
  playWalk,
  rankFrames,
  sameFrames,
  setText,
  specProblems,
  tiedNow,
  walkReducer,
  type WalkAction,
  type WalkState,
} from "../sandbox/stereoWalkModel";
import type { StereoWalkSpec } from "../sandbox/stereoWalkSpec";
import { StereoWalkQuestion } from "../sandbox/StereoWalkQuestion";
import { BADGE_LABEL, SLOT_FOR_BADGE, SLOT_FOR_KIND, lessonStereoItems, planLesson } from "../beats/template";

const mol = (id: string) => {
  const m = stereoMolecule(id);
  if (m === null) throw new Error(id);
  return m;
};
const tap = (atom: number): WalkAction => ({ type: "tap", atom });
const yes: WalkAction = { type: "answer", yes: true };
const no: WalkAction = { type: "answer", yes: false };
const next: WalkAction = { type: "next" };

/** Tap each order frame's parts in RDKit's order (one member of each part), pressing Next after each frame. */
function rankRight(state: WalkState): WalkState {
  let s = state;
  while (s.stage === "rank") {
    const f = s.frames[s.frameAt]!;
    if (f.kind === "order") {
      while (!s.frameDone) s = walkReducer(s, tap(f.parts[s.taken]![0]!));
    }
    s = walkReducer(s, next);
  }
  return s;
}

describe("rank frames come from RDKit's sphere steps", () => {
  it("2-bromobutane C2: Br first, then the two carbons step out and ethyl wins", () => {
    // RDKit: ranking [Br 2, C3 3, C1 0, H 5]; ethyl and methyl split at sphere 2.
    const m = mol("bromobutane");
    expect(priorities(m, 1)).toEqual([2, 3, 0, 5]);
    const frames = rankFrames(m, 1);
    expect(frames.map((f) => [f.kind, f.sphere, f.members])).toEqual([
      ["order", 1, [0, 2, 3, 5]],
      ["order", 2, [0, 3]],
    ]);
    expect(frames[0]!.kind === "order" && frames[0]!.parts).toEqual([[2], [0, 3], [5]]);
    expect(splitSphere(sphereSteps(m, 1), 0, 3)).toBe(2);
    const sets = frames[1]!.branches.map((b) => [b.from, setText(b, 2)]);
    expect(sets).toEqual([
      [0, "(H, H, H)"],
      [3, "(C, H, H)"],
    ]);
  });

  it("3-methylhexane C4: three carbons tie, methyl drops at sphere 2, propyl beats ethyl at sphere 3", () => {
    // SMILES CCC[C@@H](C)CC: 2 starts propyl, 4 is methyl, 5 starts ethyl. RDKit ranking [2, 5, 4, 7].
    const m = mol("methylhexane");
    expect(priorities(m, 3)).toEqual([2, 5, 4, 7]);
    const frames = rankFrames(m, 3);
    expect(frames.map((f) => (f.kind === "order" ? [f.sphere, f.parts] : [f.sphere, "tied"]))).toEqual([
      [1, [[2, 4, 5], [7]]],
      [2, [[2, 5], [4]]],
      [3, [[2], [5]]],
    ]);
  });

  it("alanine: the carboxyl carbon's set counts the C=O oxygen twice", () => {
    const m = mol("alanine");
    const f = rankFrames(m, 1)[1]!;
    expect(f.sphere).toBe(2);
    expect(f.branches.map((b) => [b.from, setText(b, 2)])).toEqual([
      [2, "(H, H, H)"],
      [3, "(O, O, O)"],
    ]);
    expect(f.branches.find((b) => b.from === 3)!.atoms.some((a) => a.dup)).toBe(true);
  });

  it("glyceraldehyde: CHO (O, O, H) beats CH2OH (O, H, H)", () => {
    // OC[C@@H](O)C=O: centre 2; 1 is CH2OH, 3 is OH, 4 is CHO. RDKit ranking [3, 4, 1, 6].
    const m = mol("glyceraldehyde");
    expect(priorities(m, 2)).toEqual([3, 4, 1, 6]);
    const f = rankFrames(m, 2)[1]!;
    expect(f.branches.map((b) => [b.from, setText(b, 2)])).toEqual([
      [1, "(O, H, H)"],
      [4, "(O, O, H)"],
    ]);
  });

  it("lactic acid: COOH beats CH3 one atom out, with the doubled O", () => {
    // C[C@@H](O)C(=O)O: centre 1; 0 is CH3, 2 is OH, 3 is COOH. RDKit ranking [2, 3, 0, 6].
    const m = mol("lactic-acid");
    expect(priorities(m, 1)).toEqual([2, 3, 0, 6]);
    expect(rankFrames(m, 1)[1]!.branches.map((b) => [b.from, setText(b, 2)])).toEqual([
      [0, "(H, H, H)"],
      [3, "(O, O, O)"],
    ]);
  });

  it("3-methylcyclohexanone: the ring arm that reaches the C=O carbon sooner wins, at sphere 3", () => {
    // C[C@@H]1CCCC(=O)C1: centre 1; atom 5 is the C=O carbon (6 is its O). Arm 7 is bonded to 5, arm 2 is not.
    // RDKit ranking [7, 2, 0, 8].
    const m = mol("methylcyclohexanone");
    expect(priorities(m, 1)).toEqual([7, 2, 0, 8]);
    expect(m.atoms[6]!.el).toBe("O");
    expect(m.bonds.find((b) => (b.a === 5 && b.b === 6) || (b.a === 6 && b.b === 5))?.order).toBe(2);
    const bonded = (x: number, y: number) => m.bonds.some((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x));
    expect(bonded(7, 5)).toBe(true);
    expect(bonded(2, 5)).toBe(false);
    expect(splitSphere(sphereSteps(m, 1), 7, 2)).toBe(3);
  });

  it("every labelled centre in the set walks to four separate groups", () => {
    for (const id of ["butan-2-ol-a", "alanine", "bromobutane", "methylhexane", "glyceraldehyde", "lactic-acid", "methylcyclohexanone", "menthol", "limonene", "carvone", "ibuprofen"]) {
      const m = mol(id);
      for (const c of stereocenters(m)) {
        const s = rankRight(initialWalk({ id: "t", moleculeId: id, parts: ["rank"], atom: c }));
        expect(s.stage, `${id} ${c}`).toBe("done");
        expect([...knownRanks(s).entries()].sort((a, b) => a[1] - b[1]).map(([x]) => x), `${id} ${c}`).toEqual(priorities(m, c));
      }
    }
  });
});

describe("the same-groups walk explains a no", () => {
  it("3-pentanol C3: the two ethyls step out to the end and never split", () => {
    const m = mol("pentan-3-ol");
    const v = verdict(m, 2);
    expect(v.verdict).toBe("twoSame");
    expect(v.verdict === "twoSame" && v.same).toEqual([1, 4]);
    const frames = sameFrames(m, 2);
    expect(frames.map((f) => [f.sphere, f.branches.map((b) => setText(b, f.sphere))])).toEqual([
      [1, ["C", "C"]],
      [2, ["(C, H, H)", "(C, H, H)"]],
      [3, ["(H, H, H)", "(H, H, H)"]],
    ]);
  });

  it("a CH2 has two same H, with no walk to show", () => {
    const m = mol("pentan-3-ol");
    expect(verdict(m, 1).verdict).toBe("twoSame");
    expect(sameFrames(m, 1)).toEqual([]);
  });
});

describe("the question flow", () => {
  const full: StereoWalkSpec = { id: "t-full", moleculeId: "bromobutane", parts: ["find", "rank", "label"] };

  it("plays find, rank, label right first time and is not missed", () => {
    let s = playWalk(full, [tap(1), yes]);
    expect(s.stage).toBe("rank");
    expect(s.centre).toBe(1);
    // Sphere 1: Br, then a carbon takes both carbons as a tied block; H is last on its own.
    s = walkReducer(s, tap(2));
    expect(knownRanks(s).get(2)).toBe(1);
    s = walkReducer(s, tap(0));
    expect(s.frameDone).toBe(true);
    expect(tiedNow(s).sort()).toEqual([0, 3]);
    expect(knownRanks(s).get(5)).toBe(4);
    s = walkReducer(s, next);
    expect(s.frameAt).toBe(1);
    // Sphere 2: ethyl (3) wins over methyl (0).
    s = walkReducer(s, tap(3));
    expect(s.frameDone).toBe(true);
    s = walkReducer(s, next);
    expect(s.stage).toBe("label");
    s = walkReducer(s, { type: "hand", hand: cipLabel(mol("bromobutane"), 1)! });
    expect(s.stage).toBe("done");
    expect(s.missed).toBe(false);
    expect(cipLabel(mol("bromobutane"), 1)).toBe("R");
  });

  it("a tap on any atom of a branch counts as that branch", () => {
    const m = mol("bromobutane");
    const f = rankFrames(m, 1)[1]!;
    // Atom 4 (the ethyl's CH3) belongs to branch 3 by sphere 2.
    expect(memberFor(m, 1, f, 4)).toBe(3);
    expect(memberFor(m, 1, f, 2)).toBe(null);
  });

  it("a no on a twoSame atom plays the walk, then sends the student back to find", () => {
    let s = playWalk({ id: "t", moleculeId: "pentan-3-ol", parts: ["find"] }, [tap(2), no]);
    expect(s.stage).toBe("explain");
    expect(s.missed).toBe(false);
    s = walkReducer(walkReducer(walkReducer(s, next), next), next);
    expect(s.stage).toBe("find");
    expect(s.cleared).toEqual([2]);
    // No stereocenter in 3-pentanol: None here is right.
    s = walkReducer(s, { type: "none" });
    expect(s.stage).toBe("done");
    expect(s.missed).toBe(false);
  });

  it("a fixed atom asks about that atom only and ends after the walk", () => {
    let s = initialWalk({ id: "t", moleculeId: "pentan-3-ol", parts: ["find"], atom: 2 });
    expect(s.picked).toBe(2);
    s = walkReducer(s, tap(1));
    expect(s.picked).toBe(2);
    s = walkReducer(s, yes);
    expect(s.missed).toBe(true);
    expect(s.stage).toBe("explain");
    s = walkReducer(walkReducer(walkReducer(s, next), next), next);
    expect(s.stage).toBe("done");
  });

  it("None here on a molecule that has one is a miss", () => {
    const s = playWalk(full, [{ type: "none" }]);
    expect(s.missed).toBe(true);
    expect(s.stage).toBe("find");
  });

  it("a wrong no on a stereocenter is a miss and still goes on to rank it", () => {
    const s = playWalk(full, [tap(1), no]);
    expect(s.missed).toBe(true);
    expect(s.stage).toBe("rank");
  });

  it("taps a non-candidate (the drawn H) as nothing", () => {
    const s = playWalk(full, [tap(5)]);
    expect(s.picked).toBe(null);
  });

  it("shows the order after the second miss on one screen", () => {
    let s = initialWalk({ id: "t", moleculeId: "bromobutane", parts: ["rank"], atom: 1 });
    s = walkReducer(s, tap(5));
    expect(s.missed).toBe(true);
    expect(s.frameDone).toBe(false);
    s = walkReducer(s, tap(0));
    expect(s.frameDone).toBe(true);
    expect(s.note?.text).toBe("Here is the order: Br, then C = C, then H.");
  });

  it("a wrong R/S is a miss, and the note gives RDKit's label", () => {
    const s = rankRight(initialWalk({ id: "t", moleculeId: "alanine", parts: ["rank", "label"], atom: 1 }));
    expect(s.stage).toBe("label");
    expect(cipLabel(mol("alanine"), 1)).toBe("S");
    const done = walkReducer(s, { type: "hand", hand: "R" });
    expect(done.missed).toBe(true);
    expect(done.note?.text).toBe("It is S. With 4 at the back, 1 to 2 to 3 turns counterclockwise.");
  });
});

describe("the pool", () => {
  const all = [...STEREO_WALK_SAMPLES, ...Object.values(STEREO_WALK_POOLS).flat()];

  it("every spec can be played", () => {
    for (const e of all) expect(specProblems(e.item.question), e.id).toEqual([]);
  });

  it("ids are unique and match their question's id", () => {
    expect(new Set(STEREO_WALK_SAMPLES.map((e) => e.id)).size).toBe(STEREO_WALK_SAMPLES.length);
    for (const e of all) expect(e.item.question.id).toBe(e.id);
  });

  it("each sample plays to the end when answered right, without a miss", () => {
    for (const e of STEREO_WALK_SAMPLES) {
      const q = e.item.question;
      const m = mol(q.moleculeId);
      let s = initialWalk(q);
      if (s.stage === "find") {
        const target = q.atom ?? stereocenters(m)[0];
        if (target === undefined) s = walkReducer(s, { type: "none" });
        else {
          s = walkReducer(walkReducer(s, tap(target)), { type: "answer", yes: verdict(m, target).verdict === "stereocenter" });
          while (s.stage === "explain") s = walkReducer(s, next);
        }
      }
      s = rankRight(s);
      if (s.stage === "label") s = walkReducer(s, { type: "hand", hand: cipLabel(m, s.centre!)! });
      expect(s.stage, e.id).toBe("done");
      expect(s.missed, e.id).toBe(false);
    }
  });

  it("rejects specs that cannot be played", () => {
    expect(specProblems({ id: "x", moleculeId: "nope", parts: ["find"] })).not.toEqual([]);
    expect(specProblems({ id: "x", moleculeId: "pentan-3-ol", parts: ["find", "rank"], atom: 2 })).not.toEqual([]);
    expect(specProblems({ id: "x", moleculeId: "bromobutane", parts: ["rank"] })).not.toEqual([]);
    expect(specProblems({ id: "x", moleculeId: "butan-2-ol-flat", parts: ["rank", "label"], atom: 1 })).not.toEqual([]);
    expect(specProblems({ id: "x", moleculeId: "bromobutane", parts: ["find", "label"] })).not.toEqual([]);
  });
});

describe("the lesson template plays it", () => {
  it("gives u0-stereo a poolStereo step in produce, after its quick questions and board", () => {
    const kinds = planLesson("u0-stereo")?.steps.map((s) => s.beat.kind);
    expect(kinds?.at(-1)).toBe("poolStereo");
    expect(lessonStereoItems("u0-stereo").map((e) => e.id)).toEqual(STEREO_WALK_POOLS["u0-stereo"]!.map((e) => e.id));
    expect(SLOT_FOR_KIND.poolStereo).toBe("produce");
    expect(SLOT_FOR_BADGE.poolStereo).toBe("produce");
    expect(BADGE_LABEL.poolStereo.length).toBeGreaterThan(3);
  });

  it("only touches nodes outside the units the Orgo II workflow is editing", () => {
    for (const node of Object.keys(STEREO_WALK_POOLS)) expect(node).toMatch(/^u[01]-/);
  });

  it("renders every sample on the server with no NaN or undefined", () => {
    for (const e of STEREO_WALK_SAMPLES) {
      const html = renderToStaticMarkup(createElement(StereoWalkQuestion, { question: e.item.question }));
      expect(html, e.id).toContain("<svg");
      expect(html, e.id).not.toMatch(/NaN|undefined/);
    }
  });
});
