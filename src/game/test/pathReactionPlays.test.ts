/**
 * Reaction lessons (design: documentation/designs/reaction-lessons.md, steps 1 to 5).
 *
 * The first block is the design's step 1: which Path lessons can play a reaction in the player today, counted by
 * running the player's own scene code, and which cannot. The lists are pinned, so a lesson that gains or loses its
 * reaction shows up here.
 */
import { describe, expect, it } from "vitest";
import type { MechanismState, MechanismStep } from "@blueberry/chem-core";
import catalogue from "../../../documentation/designs/reaction-catalogue.json";
import { hashParam, hrefForPathNode, parseHash } from "../app/routes";
import { bondEnds, buildMechanismScenes, padBox, skeletalFrame } from "../cards/wheel/skeletalScene";
import { buildTimeline, endOfStep, frameAt, PRE_MS } from "../cards/wheel/playerModel";
import type { GenArrow, GenState, WheelStep } from "../cards/wheel/types";
import { PATHWAY_UNITS, pathwayNode } from "../demo/pathwayMap";
import { nodeSheetModel, type SheetNode } from "../pathway-sheet/nodeSheetModel";
import { WATCH_INDEX } from "../pathway-sheet/watchIndex.generated";
import { lessonFor, loadPlay, neighbours, stillsFor, teachFor, unitLabel } from "../pathway-sheet/play/playModel";
import { REACTION_LESSONS } from "../pathway-sheet/play/reactionPlays.generated";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { findQuestion } from "../tabs/trainer/engine/question";

const NODES = PATHWAY_UNITS.flatMap((u) => u.nodes);

/** A trainer step in the player's shape, only to ask whether the player could draw it. No screen uses this. */
function asWheelStep(step: MechanismStep, hints: readonly Readonly<Record<string, { x: number; y: number }>>[]): WheelStep {
  const state = (s: MechanismState, at: (typeof hints)[number]): GenState => ({
    species: s.members.map((m) => ({
      id: m.species.id,
      atoms: m.species.atoms.map((a) => ({ id: a.id, el: a.element, charge: a.formalCharge, lonePairs: a.lonePairs, h: a.implicitHydrogens, x: at[a.id]?.x ?? NaN, y: at[a.id]?.y ?? NaN })),
      bonds: m.species.bonds.map((b) => ({ id: b.id, a: b.a, b: b.b, order: b.order as 1 | 2 | 3 })),
    })),
  });
  const arrows = step.arrows.map((ar): GenArrow => ({
    id: ar.id,
    electrons: ar.electrons,
    source: ar.source.kind === "bond" ? { bond: ar.source.bondId } : { lonePair: ar.source.atomId },
    sink: ar.sink.kind === "atom" ? { atom: ar.sink.atomId } : { between: [ar.sink.atomIds[0], ar.sink.atomIds[1]] },
  }));
  return { id: step.id, kind: step.identity.elementaryStep, caption: "", from: state(step.from, hints[0]!), to: state(step.to, hints[1]!), arrows };
}

/** True when the player's own code can lay out and draw every step, start, middle and end. */
function plays(steps: readonly WheelStep[]): boolean {
  try {
    // The player names a bond by its two atoms ("b1-2"); any other name leaves its arrow with no ends.
    for (const s of steps) for (const ar of s.arrows) if ("bond" in ar.source && bondEnds(ar.source.bond).some((id) => !s.from.species.some((sp) => sp.atoms.some((a) => a.id === id)))) return false;
    return buildMechanismScenes(steps, true).every((scene) =>
      [0, 0.5, 1].every((p) => {
        const f = skeletalFrame(scene, p, { box: padBox(scene.box, 1), widthPx: 358, heightPx: 300 });
        return f.atoms.length > 0 && f.atoms.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y)) && f.arrows.every((a) => Number.isFinite(a.from.x) && Number.isFinite(a.to.x));
      }),
    );
  } catch {
    return false;
  }
}

describe("step 1: which Path lessons can play in the player", () => {
  it("every lesson the sheet offers plays, start to finish", async () => {
    for (const lesson of REACTION_LESSONS)
      for (const play of lesson.plays) {
        const { mech } = await loadPlay(play);
        expect(mech.steps.length, play.id).toBe(play.steps);
        expect(plays(mech.steps), `${lesson.node} ${play.id}`).toBe(true);
      }
  }, 30_000);

  it("lists the lessons that can be watched", () => {
    expect(REACTION_LESSONS.map((l) => l.node)).toMatchInlineSnapshot(`
      [
        "u1-12v14",
        "u1-hx-dienes",
        "u1-da",
        "u1-da-predict",
        "u3-arenium",
        "u3-halo",
        "u3-nitration",
        "u3-fc-alkyl",
        "u3-fc-acyl",
        "u3-c-to-ch2",
        "u4-snar",
        "u4-benzyne",
        "u4-mechanism",
        "u5-roh-rx",
        "u5-dehydration",
        "u5-williamson",
        "u5-cleavage",
        "u5-ep-base",
        "u5-anti-diol",
        "u7-mechanism",
        "u7-grignard",
        "u7-hydride",
        "u7-cannizzaro",
        "u7-hydration",
        "u7-cyanohydrin",
        "u7-acetal",
        "u7-thioacetal",
        "u7-protect",
        "u7-imine",
        "u7-ald-to-acid",
        "u7-enamine",
        "u7-to-ch2",
        "u7-12v14",
        "u7-bv",
        "u8-tetrahedral",
        "u8-acylcl-all",
        "u8-to-anhydride",
        "u8-anhydride",
        "u8-fischer",
        "u8-hydrolysis",
        "u8-transester",
        "u8-decarb",
        "u8-lialh4",
        "u8-organomet",
        "u9-tautomer",
        "u9-halo-acid",
        "u9-halo-base",
        "u9-haloform",
        "u9-alkylation",
        "u9-acetoacetic",
        "u9-aldol",
        "u9-aldol-cond",
        "u9-crossed",
        "u9-intra",
        "u9-claisen",
        "u9-dieckmann",
        "u9-crossed-claisen",
        "u9-michael",
        "u9-robinson",
        "u10-direct-alk",
        "u10-hofmann-e",
        "u10-cope",
        "u10-red-amination",
        "u10-gabriel",
        "u10-azide",
        "u10-hofmann-r",
        "u10-curtius",
        "u10-acyl-protect",
        "u10-diazonium",
        "u10-azo",
        "u12-da",
        "u12-electro",
        "u12-cope",
        "u12-claisen",
      ]
    `);
  });

  // The trainer's older entries name their bonds by hand ("bb12"); the player finds an arrow's ends from the name
  // itself ("b1-2"), so none of them can play as it is. They also carry no caption, and were not made with RDKit.
  it("lists the lessons with their own drawn steps that cannot play yet", () => {
    const left = NODES.filter((n) => WATCH_INDEX[n.id] === undefined && n.playable !== undefined && n.playable.kind !== "beat");
    for (const n of left) {
      const q = findQuestion(n.playable as { kind: "reaction" | "sequence" | "resonance"; id: string });
      expect(q, n.id).not.toBeNull();
      expect(plays(q!.steps.map((s) => asWheelStep(s.step, [s.fromHints, s.toHints]))), n.id).toBe(false);
    }
    expect(left.map((n) => n.id)).toMatchInlineSnapshot(`
      [
        "u3-sulfo",
        "u4-meisenheimer",
        "u5-tosylate",
        "u5-epoxidation",
        "u5-ep-acid",
        "u7-wittig",
        "u8-acidity",
        "u8-to-acylcl",
        "u8-amide-hyd",
        "u8-nitrile",
        "u8-dibal",
        "u8-gilman",
        "u9-enolate-res",
        "u9-malonic",
        "u9-cuprate",
        "u10-amide-red",
        "u10-nitrile-red",
        "u10-diazo-sub",
        "u11-phenoxide",
      ]
    `);
  });
});

describe("the links", () => {
  it("every sandbox mechanism that names a lesson is on that lesson, and Push the arrows opens a real one", () => {
    for (const m of SANDBOX_MECHANISMS)
      for (const node of m.pathwayNodes) expect(lessonFor(node)?.plays.some((p) => p.id === m.id), `${m.id} ${node}`).toBe(true);
    for (const [node, row] of Object.entries(WATCH_INDEX)) {
      expect(lessonFor(node)?.plays[0]!.steps).toBe(row.steps);
      if (row.push !== undefined) expect(SANDBOX_MECHANISMS.some((m) => m.id === row.push && m.pathwayNodes.includes(node)), node).toBe(true);
    }
    expect(Object.keys(WATCH_INDEX)).toEqual(REACTION_LESSONS.map((l) => l.node));
  });

  it("no checkpoint is a reaction lesson, and the order is the Path's", () => {
    const order = NODES.map((n) => n.id);
    const at = REACTION_LESSONS.map((l) => order.indexOf(l.node));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const l of REACTION_LESSONS) {
      expect(pathwayNode(l.node)?.role, l.node).not.toBe("quiz");
      expect(l.title).toBe(pathwayNode(l.node)?.title);
    }
  });

  it("next and previous walk the list and stop at its ends", () => {
    const first = REACTION_LESSONS[0]!;
    const last = REACTION_LESSONS[REACTION_LESSONS.length - 1]!;
    expect(neighbours(first.node).previous).toBeNull();
    expect(neighbours(first.node).next?.node).toBe(REACTION_LESSONS[1]!.node);
    expect(neighbours(last.node).next).toBeNull();
    expect(neighbours("nope")).toEqual({ previous: null, next: null });
    expect(unitLabel("u9-aldol")).toBe("Unit 9");
  });
});

describe("the lesson sheet's keys", () => {
  const sheet = (id: string, state: SheetNode["state"] = "current"): SheetNode => ({ id, kind: "spine", state, title: "T", blurb: "", practiceHref: "#/x" });
  it("offers watching on a finished lesson that has a reaction, and nowhere else (owner, 28 Dec 2026)", () => {
    for (const n of NODES) {
      expect(nodeSheetModel(sheet(n.id, "done")).watch !== null, n.id).toBe(lessonFor(n.id) !== null);
      expect(nodeSheetModel(sheet(n.id)).watch, n.id).toBeNull();
      expect(nodeSheetModel(sheet(n.id, "locked")).watch, n.id).toBeNull();
    }
    // No step count: only what the student can do with it.
    expect(nodeSheetModel(sheet("u9-michael", "done")).watch).toEqual({ push: "michael-diethyl-malonate-mvk" });
    expect(nodeSheetModel(sheet("u7-imine", "done")).watch).toEqual({ push: null });
  });
});

describe("the Intermediates strip", () => {
  it("has the start and one still per step, every lone pair and charge the step's own, no arrows", async () => {
    for (const lesson of REACTION_LESSONS)
      for (const play of lesson.plays) {
        const { mech } = await loadPlay(play);
        const stills = stillsFor(mech, play.ends);
        expect(stills).toHaveLength(mech.steps.length + 1);
        expect(stills[0]!.title).toBe("Start");
        expect(stills[stills.length - 1]!.title).toBe("Product");
        stills.forEach((s, i) => {
          expect(s.afterStep).toBe(i);
          expect(s.scene.arrows).toEqual([]);
          const state = i === 0 ? mech.steps[0]!.from : mech.steps[i - 1]!.to;
          // The still is about the molecule being built: the largest one in the flask is always in it.
          const heavy = (sp: (typeof state.species)[number]) => sp.atoms.filter((a) => a.el !== "H").length;
          const largest = Math.max(...state.species.map(heavy));
          const drawn = new Set(s.scene.atoms.map((a) => a.id));
          expect(state.species.some((sp) => heavy(sp) === largest && sp.atoms.every((a) => drawn.has(a.id) || a.el === "H")), `${play.id} still ${i} leaves out the main molecule`).toBe(true);
          const made = new Map(state.species.flatMap((sp) => sp.atoms).map((a) => [a.id, a]));
          for (const a of s.scene.atoms) {
            const own = made.get(a.id);
            if (own === undefined) continue;
            expect(i === 0 ? a.lp0 : a.lp1, `${play.id} still ${i} ${a.id}`).toBe(own.lonePairs);
            expect(i === 0 ? a.charge0 : a.charge1).toBe(own.charge);
          }
        });
        expect(teachFor(mech).numbered(0).length).toBeGreaterThan(0);
      }
  }, 30_000);

  it("takes its names only from the reaction catalogue", () => {
    const said = (catalogue as { reactions: { mechanism?: { intermediates?: string } }[] }).reactions.map((r) => (r.mechanism?.intermediates ?? "").toLowerCase()).join(" | ");
    for (const l of REACTION_LESSONS)
      for (const p of l.plays) {
        expect(p.ends).toHaveLength(p.steps - 1);
        for (const name of p.ends) if (name !== null) expect(said, `${p.id} ${name}`).toContain(name.toLowerCase());
      }
  });

  it("a tap lands the player on the end of that step", () => {
    const tl = buildTimeline([{}, {}, {}], 0, PRE_MS);
    expect(endOfStep(tl, 0)).toBe(0);
    expect(frameAt(tl, endOfStep(tl, 2))).toEqual({ index: 1, progress: 1 });
    expect(frameAt(tl, endOfStep(tl, 9))).toEqual({ index: 2, progress: 1 });
  });
});

describe("hrefForPathNode", () => {
  it("names the unit that holds the lesson, for every lesson", () => {
    for (const u of PATHWAY_UNITS) for (const n of u.nodes) expect(hrefForPathNode(n.id)).toBe(`#/app/pathway?unit=${u.id}&node=${n.id}`);
  });
  it("reads back through the route table, and an unknown lesson still lands on the Path", () => {
    expect(parseHash(hrefForPathNode("u9-aldol", { watch: true }))).toEqual({ kind: "tab", tab: "pathway", rest: [] });
    expect(parseHash(hrefForPathNode("nonsense"))).toEqual({ kind: "tab", tab: "pathway", rest: [] });
    const real = globalThis.window;
    Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: hrefForPathNode("u9-aldol", { watch: true }), search: "" } } });
    try {
      expect([hashParam("unit"), hashParam("node"), hashParam("watch")]).toEqual(["u9", "u9-aldol", "1"]);
    } finally {
      Object.defineProperty(globalThis, "window", { configurable: true, value: real });
    }
  });
});
