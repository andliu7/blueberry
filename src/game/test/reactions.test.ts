/**
 * The reaction registry: every entry must actually run through the same
 * machinery the trainer uses, because "replicatable for any reaction" is a
 * claim about data, and data only proves itself by being executed.
 *
 * These tests import the registry, which already means every step passed
 * chem-core's constructors (a conservation error throws at module load), and
 * then walk each entry through layout, scene building, grading and the
 * orbit-drag geometry.
 */

import { describe, expect, it } from "vitest";

import { arrowLegalityFindings } from "@blueberry/chem-core";
import { layoutState } from "../render/layout/layout";
import { buildStepScene } from "../render/layout/stepScene";
import { gradeDrawing } from "../tabs/trainer/grade";
import { orbitPoint, resettleOpenAngles, terminalNeighbor } from "../tabs/trainer/hitLayout";
import { TRAINER_REACTIONS } from "../demo/reactions";
import { TRAINER_SEQUENCES } from "../demo/sequences";
import { RESONANCE_HUNT } from "../demo/resonance";
import { resolveBeat } from "../beats/BeatRunner";
import { PATHWAY_UNITS, coverage } from "../demo/pathwayMap";

describe("the reaction registry", () => {
  it("holds at least three reactions, per the owner's more-examples requirement", () => {
    expect(TRAINER_REACTIONS.length).toBeGreaterThanOrEqual(3);
  });

  for (const reaction of TRAINER_REACTIONS) {
    describe(reaction.title, () => {
      it("lays out and builds a scene from its own hints", () => {
        const scene = buildStepScene(reaction.step, layoutState(reaction.step.from, reaction.fromHints), layoutState(reaction.step.to, reaction.toHints));
        for (const member of reaction.step.from.members) {
          for (const atom of member.species.atoms) {
            expect(scene.atoms.some((candidate) => candidate.id === atom.id), atom.id).toBe(true);
          }
        }
      });

      it("carries authored arrows that are legal on its own from state", () => {
        expect(arrowLegalityFindings(reaction.step.arrows, reaction.step.from)).toEqual([]);
      });

      it("grades its own authored answer correct", () => {
        expect(gradeDrawing(reaction.step, reaction.step.arrows).kind).toBe("correct");
      });
    });
  }
});

describe("the pi push is an animatable event", () => {
  it("the carbonyl C=O carries order 2 into the step and order 1 out of it", () => {
    // The owner's report verbatim: "the carbonyl is not pushing the bond to
    // the oxygen to form the tetrahedral intermediate." The cause was the
    // scene merging the pair at max(2,1)=2, which rendered a static double
    // bond through the whole animation and a chemically wrong final frame.
    const reaction = TRAINER_REACTIONS.find((entry) => entry.id === "carbonyl-addition");
    if (reaction === undefined) throw new Error("carbonyl-addition missing");
    const scene = buildStepScene(reaction.step, layoutState(reaction.step.from, reaction.fromHints), layoutState(reaction.step.to, reaction.toHints));
    const co = scene.bonds.find((bond) => (bond.a === "c1" && bond.b === "o2") || (bond.a === "o2" && bond.b === "c1"));
    if (co === undefined) throw new Error("no C=O in scene");
    expect(co.phase).toBe("persistent");
    expect(co.order).toBe(2);
    expect(co.toOrder).toBe(1);
  });

  it("an order drop on a persisting bond marks a release burst", () => {
    const reaction = TRAINER_REACTIONS.find((entry) => entry.id === "carbonyl-addition");
    if (reaction === undefined) throw new Error("carbonyl-addition missing");
    const scene = buildStepScene(reaction.step, layoutState(reaction.step.from, reaction.fromHints), layoutState(reaction.step.to, reaction.toHints));
    expect(scene.breakingMidpoints.length).toBeGreaterThanOrEqual(1);
  });
});

describe("the orbit drag geometry", () => {
  it("finds the swing neighbour for every terminal atom in every reaction", () => {
    // The hydroxide H orbits its O; HCl's H orbits Cl; bromomethane's Br
    // orbits C. Multi-bonded atoms never orbit.
    const sn2 = TRAINER_REACTIONS.find((entry) => entry.id === "sn2");
    if (sn2 === undefined) throw new Error("sn2 missing from the registry");
    expect(terminalNeighbor(sn2.step, "h1")).toBe("o1");
    expect(terminalNeighbor(sn2.step, "br1")).toBe("c1");
    expect(terminalNeighbor(sn2.step, "c1")).toBe(null);
    expect(terminalNeighbor(sn2.step, "o1")).toBe(null);
  });

  it("constrains the orbit to the press-time radius whatever the pointer does", () => {
    const neighbour = { x: 100, y: 100 };
    for (const pointer of [
      { x: 500, y: 100 },
      { x: 100, y: -300 },
      { x: 101, y: 101 },
      { x: -50, y: 240 },
    ]) {
      const p = orbitPoint(neighbour, 72, pointer);
      expect(Math.hypot(p.x - neighbour.x, p.y - neighbour.y)).toBeCloseTo(72, 6);
    }
  });

  it("degenerate pointer on the neighbour still returns a point on the circle", () => {
    const p = orbitPoint({ x: 10, y: 10 }, 50, { x: 10, y: 10 });
    expect(Math.hypot(p.x - 10, p.y - 10)).toBeCloseTo(50, 6);
  });

  it("re-settles the open angle to face away from the swung bond", () => {
    const sn2 = TRAINER_REACTIONS.find((entry) => entry.id === "sn2");
    if (sn2 === undefined) throw new Error("sn2 missing from the registry");
    const scene = buildStepScene(sn2.step, layoutState(sn2.step.from, sn2.fromHints), layoutState(sn2.step.to, sn2.toHints));
    // Move the hydroxide H from below-left of O to directly ABOVE it, then
    // re-settle: O's open direction must now point broadly DOWN (away from H).
    const o = scene.atoms.find((atom) => atom.id === "o1");
    if (o === undefined) throw new Error("no o1");
    const moved = {
      ...scene,
      atoms: scene.atoms.map((atom) => (atom.id === "h1" ? { ...atom, from: { ...atom.from, pos: { x: o.from.pos.x, y: o.from.pos.y + 1, z: 0 } } } : atom)),
    };
    const settled = resettleOpenAngles(moved);
    const settledO = settled.atoms.find((atom) => atom.id === "o1");
    if (settledO === undefined) throw new Error("no settled o1");
    // Away from a bond pointing +y is an angle pointing -y.
    expect(Math.sin(settledO.from.openAngle)).toBeLessThan(-0.9);
  });
});

describe("the pathway map is a truthful ledger", () => {
  it("every playable link resolves to a real trainer entry", () => {
    for (const unit of PATHWAY_UNITS) {
      for (const node of unit.nodes) {
        if (node.playable === undefined) continue;
        const { kind, id } = node.playable;
        // A beat link promises a lesson surface rather than a trainer entry,
        // so it is resolved against the beat content. Falling through to the
        // resonance list would have quietly passed every beat link.
        const found =
          kind === "reaction"
            ? TRAINER_REACTIONS.some((entry) => entry.id === id)
            : kind === "sequence"
              ? TRAINER_SEQUENCES.some((entry) => entry.id === id)
              : kind === "beat"
                ? resolveBeat(id, 1) !== null
                : RESONANCE_HUNT.some((entry) => entry.id === id);
        expect(found, `${node.id} links ${kind}:${id}`).toBe(true);
      }
    }
  });

  // CHANGED 2026-10-07 with the data, was 192 and 86: Unit 1 was rebuilt from the owner's
  // whiteboard (8 nodes to 24, spine 4 to 18) and no longer mirrors the PDF inventory.
  // Restored 2026-10-17 (Unit 2 draft, round 3): round 2 had moved this pin to 105 by making Unit 2 spine; the
  // brief kept Unit 2 as gates, so the owner's pin stands at 100 until the owner decides otherwise.
  // CHANGED 2026-10-23, 100 to 102: the learner audit's top-25 #13 (documentation/CONTENT-AUDIT-OCT-23.md)
  // moved u3-fc-alkyl and u3-benzylic-ox from side quests onto the Unit 3 main line. Total unchanged.
  // CHANGED 2026-11-30, 214 to 227 nodes: Unit 6 gained seven lessons (six main line, one side quest) and its five
  // gates became main line (UNIT-6-PLAN, owner questions 1 and 3); Unit 4 gained six main-line lessons the same day
  // (UNIT-4-PLAN). u4-benzyne stays a side quest until the reorder pass promotes it, so 119 spine, not 120.
  // CHANGED 2026-11-30 (later), 227 to 233 nodes: Unit 6's three stage quizzes (main line) and mass spectrometry
  // moved to a side quest (UNIT-6-PLAN, owner question 2, the plan's proposal), plus Unit 4's three stage quizzes.
  // Spine 119 to 125: Unit 6 +3 quizzes -1 (mass spectrometry), the rest from the Unit 4 run the same day.
  // CHANGED 2026-11-30 (Unit 3 run), 233 to 234 nodes, spine 125 to 129 (UNIT-3-PLAN): four main-line lessons
  // (u3-activation, u3-two-groups, u3-seq-flip, u3-synthesis) and one side quest (u3-hetero-eas) added; four empty
  // side quests removed (u3-ghh, u3-vilsmeier, u3-kolbe and u3-reimer, which live in Unit 11 as u11-kolbe and u11-reimer).
  // CHANGED 2026-11-30 (Unit 2 run), 234 to 235 nodes, spine 129 to 141 (UNIT-2-PLAN, the plan's proposals): Unit 2's
  // eleven playable gates became main-line lessons, u2-nmr a side quest, and the NEW u2-phenol joined the main line.
  // CHANGED 2026-11-30 (Unit 2 stage quizzes), 235 to 238 nodes, spine 141 to 144: u2-quiz-a, -b and -c close its sections.
  // CHANGED 2026-11-30 (Unit 3 stage quizzes), 238 to 242 nodes, spine 144 to 148: u3-quiz-a to -d close its sections.
  // CHANGED 2026-11-30 (Unit 7: u7-naming, u7-faces, u7-synthesis), 242 to 245 nodes, spine 148 to 151.
  // CHANGED 2026-11-30 (Unit 7 stage quizzes), 245 to 249 nodes, spine 151 to 155: u7-quiz-a to -d close its sections.
  // CHANGED 2026-11-30 (Unit 5: u5-synthesis, UNIT-5-PLAN), 249 to 250 nodes, spine 155 to 156.
  // CHANGED 2026-11-30 (Unit 9: NEW u9-feasible, UNIT-9-PLAN), 250 to 251 nodes, spine 156 to 157.
  // CHANGED 2026-11-30 (Unit 9 section quizzes, UNIT-9-PLAN), 251 to 256 nodes, spine 157 to 164: u9-quiz-a to -e close
  // its sections, and u9-stork and u9-directed join the main line (the plan's proposal, 20 to 23 Unit 9 lessons).
  // CHANGED 2026-11-30 (Unit 5 section quizzes, UNIT-5-PLAN), 256 to 260 nodes, spine 164 to 170: u5-quiz-a to -d close
  // its sections, and u5-alkoxymerc and u5-cleavage join the main line (the plan's proposal).
  // CHANGED 2026-12-01 (Unit 8: NEW u8-acidity, u8-naming, u8-synthesis, UNIT-8-PLAN), 260 to 263 nodes, spine 170 to 173.
  // CHANGED 2026-12-01 (Unit 8 section quizzes, UNIT-8-PLAN), 263 to 268 nodes, spine 173 to 178: u8-quiz-a to -e close its sections.
  // CHANGED 2026-12-01 (Unit 10: NEW u10-diazo-route, u10-retro, UNIT-10-PLAN), plus 2 nodes, spine plus 2. Pinned at the
  // true count read that day, which also holds rows another unit's run added at the same time.
  // CHANGED 2026-12-01 (Unit 13 section quizzes, UNIT-13-PLAN): u13-quiz-a to -c, 3 nodes, all spine, are inside the 275 and 191.
  // CHANGED 2026-12-01 (Unit 10 section quizzes, UNIT-10-PLAN), 275 to 279 nodes, spine 191 to 200: u10-quiz-a to -d close
  // its sections, and u10-direct-alk, u10-hofmann-e, u10-gabriel, u10-azide and u10-hofmann-r join the main line (the plan's proposal).
  // CHANGED 2026-12-10 (orgo2-dec04, units-10-13 round 2): u12-da, u12-electro, u12-cope and u12-claisen join the main
  // line, 279 nodes, spine 200 to 204.
  it("carries the full inventory: 279 nodes, 204 of them spine", () => {
    const score = coverage();
    expect(score.total).toBe(279);
    expect(score.spineTotal).toBe(204);
  });
});
