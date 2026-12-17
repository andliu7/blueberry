/**
 * Unit 7 (aldehydes and ketones: nucleophilic addition) draft pools (src/game/content/u7/pools.ts).
 *
 * WHAT IS PINNED, mirroring u5Pools.test.ts and u6Pools.test.ts: the pool
 * contract in content/u1/types.ts (every entry a placeholder, unique ids, an
 * explanation and a provenance on every entry), the easy MCQ authoring rules
 * run unchanged, the exact size of every node, the drawing invariants, and
 * that every node with a pool can actually reach it: a lesson plays its MCQs,
 * and the two ladders and two match boards fill their lesson's order and
 * connect slots. u7-bisulfite is pinned EMPTY and, since 30 Nov, a mention only: which carbonyls form the
 * adduct and which atom of bisulfite bonds are conventions RDKit cannot
 * check, so it has no pool and keeps no map link (see the u7 owner report).
 *
 * CONCEPT IDS. CONCEPTS holds only cross-cutting ideas (oxidation state,
 * protecting groups, EWG/EDG), so Unit 7 borrows its own TOPICS ids as
 * stand-ins for the rest, as Units 2 and 6 do. Any other id must be a
 * CONCEPTS id.
 *
 * WHAT IS NOT. The chemistry. scripts/u7_pools.py derives it (graph edits for
 * addition, condensation, hydrolysis, reduction, 1,4-addition,
 * Baeyer-Villiger and Cannizzaro; atom balance for byproducts; every name
 * read back by OPSIN) and refuses to write the file when an authored key
 * disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { lessonMcqBeats, planLesson } from "../beats/template";
import { lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U7_EXAM_SOURCES, U7_OPTION_TILES, U7_POOLS, U7_SORT_FIGURES, U7_VISUALS } from "../content/u7";
import { gradeRoute } from "../beats/route/grade";
import { PATHWAY_UNITS, checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { roadOf } from "../tabs/pathway/unitShape";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u7-mechanism": 6,
  "u7-hydration": 6,
  "u7-acetal": 7,
  // 30 Nov (UNIT-7-PLAN order): u7-pro-grignard and u7-pro-ester moved here from u7-grignard and u7-hydride,
  // and u7-hydride gained the plan's u7-hdr-draw.
  "u7-protect": 8,
  "u7-imine": 7,
  "u7-enamine": 6,
  "u7-grignard": 8,
  "u7-hydride": 7,
  "u7-wittig": 6,
  "u7-12v14": 6,
  "u7-to-ch2": 7,
  "u7-cyanohydrin": 6,
  "u7-thioacetal": 6,
  "u7-derivative-tests": 6,
  "u7-hwe": 6,
  "u7-bv": 6,
  "u7-ald-to-acid": 6,
  "u7-cannizzaro": 6,
  "u7-mpv": 6,
  // NEW 30 Nov (UNIT-7-PLAN): three spine lessons, each a beat lesson with no trainer.
  "u7-naming": 6,
  // 5 Dec 2026 (orgo2-dec04, piece units-6-7): the faces worked example and the Re-face drawing (a pick, owner Q11),
  // and three route questions in u7-synthesis (owner Q12).
  "u7-faces": 8,
  // Round 3 (10 Dec 2026): Chad's Wittig and imine retrosyntheses as two more routes.
  "u7-synthesis": 14,
};

const LESSON_NODES = Object.keys(EXPECTED_SIZES);

/**
 * The four section quizzes, 30 Nov 2026 (UNIT-7-PLAN, "u7-quiz-a" to "-d"): drafts in Unit 1's quiz shape, each a
 * map node with role "quiz" whose own pool plays as one in-a-row run. Sizes and spaced items as the plan lists them,
 * with u7-qa-space-name in because u7-naming is built above it.
 */
const QUIZ_SIZES: Readonly<Record<string, number>> = { "u7-quiz-a": 8, "u7-quiz-b": 7, "u7-quiz-c": 7, "u7-quiz-d": 8 };
const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
  "u7-quiz-a": ["u7-qa-space-u2-keq", "u7-qa-space-u5-ox", "u7-qa-space-name"],
  "u7-quiz-b": ["u7-qb-space-grg", "u7-qb-space-faces"],
  "u7-quiz-c": ["u7-qc-space-acetal", "u7-qc-space-u3-ch2"],
  "u7-quiz-d": ["u7-qd-space-dh", "u7-qd-space-imine"],
};

/** Nodes whose map link was a trainer before this draft. Their link is kept; the lesson embeds the trainer. */
const TRAINER_LINKED = [
  "u7-mechanism", "u7-hydration", "u7-acetal", "u7-imine", "u7-enamine", "u7-grignard",
  "u7-hydride", "u7-wittig", "u7-12v14", "u7-to-ch2", "u7-cyanohydrin",
];

const TOPIC_STAND_INS = [
  "carbonyl_chemistry", "nucleophilic_addition_carbon", "nucleophilic_addition_oxygen",
  "nucleophilic_addition_nitrogen", "conjugate_addition", "prochirality_re_si",
  "iupac_nomenclature", "multistep_synthesis",
];

/** Lessons whose pool holds a ladder or a match board, and the step it must fill. */
const POOL_STEPS: Readonly<Record<string, string>> = {
  "u7-hydride": "poolSort",
  "u7-ald-to-acid": "poolSort",
  "u7-grignard": "poolMatch",
  "u7-derivative-tests": "poolMatch",
};

const entries: readonly (readonly [string, PoolEntry])[] = Object.entries(U7_POOLS).flatMap(([node, pool]) =>
  pool.map((entry) => [node, entry] as const),
);

const mcqs: readonly McqBeat[] = entries.flatMap(([, entry]) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));

function idAndNode(entry: PoolEntry): { readonly id: string; readonly node: string } {
  switch (entry.item.kind) {
    case "mcq":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
    case "sort":
      return { id: entry.item.content.beat.id, node: entry.item.content.beat.node };
    case "match":
      return { id: entry.item.board.beatId, node: entry.item.board.node };
    case "keqTyped": // played from content/u2energy only
      throw new Error("unexpected keqTyped item in this unit pool");
    case "nmrProduct": // played from content/u6/nmrProduct.ts only; no unit lesson pool writes one
      throw new Error("unexpected nmrProduct item in a unit pool");
    case "route": // route questions (beats/route): three in u7-synthesis since 5 Dec 2026 (scripts/u7_dec04.py)
      return { id: entry.item.spec.id, node: entry.item.spec.node };
    case "draw":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U7_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U7_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  for (const [id, cards] of Object.entries(U7_SORT_FIGURES)) {
    for (const [card, tile] of Object.entries(cards)) out.push({ where: `${id}::${card}`, figure: tile.figure });
  }
  return out;
}

describe("u7 draft pools", () => {
  it("covers exactly the authored Unit 7 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U7_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual({ ...EXPECTED_SIZES, ...QUIZ_SIZES });
  });

  it("leaves u7-bisulfite without a pool and without a map link, as a mention only (30 Nov)", () => {
    expect(U7_POOLS["u7-bisulfite"]).toBeUndefined();
    expect(pathwayNode("u7-bisulfite")?.playable).toBeUndefined();
    expect(pathwayNode("u7-bisulfite")?.mentionOnly).toBe(true);
  });

  it("marks every entry as a placeholder", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [, entry] of entries) expect(entry.placeholder, entry.id).toBe(true);
  });

  it("uses each id once, and keys every beat to the pool it sits in", () => {
    const seen = new Set<string>();
    for (const [node, entry] of entries) {
      expect(seen.has(entry.id), `${entry.id} appears twice`).toBe(false);
      seen.add(entry.id);
      expect(entry.id.startsWith("u7-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the textbook check still owed", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      expect(entry.provenance, entry.id).toContain("scripts/u7_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry ch\. \d+/);
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("gives every lesson node at least one graded MCQ", () => {
    for (const node of LESSON_NODES) {
      const graded = (U7_POOLS[node] ?? []).filter((entry) => entry.item.kind === "mcq" && entry.item.beat.levels.some((level) => level > 0));
      expect(graded.length, node).toBeGreaterThan(0);
    }
  });

  it("does not park the answer in one position across the set", () => {
    const counts = new Map<number, number>();
    for (const beat of mcqs) {
      const index = beat.options.findIndex((option) => option.id === beat.correctOptionId);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    for (const [index, count] of counts) {
      expect(count, `index ${index} holds ${count} of ${mcqs.length}`).toBeLessThanOrEqual(mcqs.length / 2);
    }
  });

  it("files every item under CONCEPTS ids, plus only the named topic stand-ins", () => {
    for (const id of TOPIC_STAND_INS) expect(Object.keys(TOPICS), id).toContain(id);
    const known = new Set([...Object.keys(CONCEPTS), ...TOPIC_STAND_INS]);
    for (const beat of mcqs) {
      expect(beat.conceptIds.length, beat.id).toBeGreaterThan(0);
      for (const id of beat.conceptIds) expect(known.has(id), `${beat.id} ${id}`).toBe(true);
    }
  });

  it("has no em dash anywhere", () => {
    const all = JSON.stringify([U7_POOLS, U7_VISUALS, U7_OPTION_TILES, U7_SORT_FIGURES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U7_POOLS)).not.toThrow();
  });
});

describe("u7 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 7 map node", () => {
    for (const node of LESSON_NODES) expect(pathwayNode(node)?.id, node).toBe(node);
  });

  it("opens the lesson from the map for every node whose link is not a kept trainer", () => {
    for (const node of LESSON_NODES) {
      const link = pathwayNode(node)?.playable;
      if (TRAINER_LINKED.includes(node)) {
        expect(link?.kind === "sequence" || link?.kind === "reaction", `${node} lost its trainer link`).toBe(true);
      } else {
        expect(link, node).toEqual({ kind: "beat", id: node });
      }
    }
  });

  it("plays every lesson pool's MCQs inside that node's lesson", () => {
    for (const node of LESSON_NODES) {
      expect(lessonPool(node).length, node).toBe(EXPECTED_SIZES[node]);
      const ids = new Set(lessonMcqBeats(node).map((beat) => beat.id));
      for (const entry of lessonPool(node)) {
        if (entry.item.kind === "mcq") expect(ids.has(entry.id), `${node} drops ${entry.id}`).toBe(true);
      }
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds.includes("mcq") || kinds.includes("meet"), `${node} plan ${kinds.join(",")}`).toBe(true);
    }
  });

  it("plays each lesson's ladder or match board in its own step", () => {
    for (const [node, kind] of Object.entries(POOL_STEPS)) {
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds, node).toContain(kind);
    }
  });

  it("embeds the kept trainer in every trainer-linked lesson", () => {
    for (const node of TRAINER_LINKED) {
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds, node).toContain("mechanism");
    }
  });

  it("hangs the new side quests at most two to a lesson (pathwayBranchDensity's rule, Unit 7 only)", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u7");
    expect(unit).toBeDefined();
    for (const stop of roadOf(unit!)) {
      const items = stop.sides.length + (stop.sidesSoon.length > 0 ? 1 : 0);
      expect(items, `u7/${stop.node.id} side lane`).toBeLessThanOrEqual(2);
    }
  });

  // CHANGED 5 Dec 2026 (orgo2-dec04, piece units-6-7): the checkpoint plays the plan's chosen 20 (U7_EXAM_SOURCES).
  it("plays the plan's chosen 20 as the Unit 7 exam, every stage, no side quest, ending on a route question", () => {
    const exam = practicePool(checkpointNodeId("u7")).map((entry) => entry.id);
    expect([...exam].sort()).toEqual(U7_EXAM_SOURCES.flat().slice().sort());
    expect(U7_EXAM_SOURCES.flat()).toHaveLength(20);
    expect(U7_EXAM_SOURCES.map((list) => list.length)).toEqual([5, 5, 5, 5]);
    const home = new Map(entries.map(([node, entry]) => [entry.id, node] as const));
    const side = new Set(["u7-mpv", "u7-cannizzaro", "u7-cyanohydrin", "u7-thioacetal", "u7-derivative-tests", "u7-ald-to-acid", "u7-hwe", "u7-bv"]);
    for (const id of exam) expect(side.has(home.get(id) ?? ""), id).toBe(false);
    const last = entries.find(([, entry]) => entry.id === U7_EXAM_SOURCES[3]!.at(-1))?.[1];
    expect(last?.item.kind).toBe("route");
  });

  it("route questions: the taught route is accepted and graded right step by step, and a wrong first step stops the walk", () => {
    const routes = entries.flatMap(([, entry]) => (entry.item.kind === "route" ? [entry.item.spec] : []));
    expect(routes.map((spec) => spec.id)).toEqual([
      "u7-sy-route-grignard", "u7-sy-route-ketone", "u7-sy-route-protect",
      // 10 Dec 2026 (critic): cross-chapter routes that start from an alkene, benzene and an alcohol.
      "u7-sy-route-ozone", "u7-sy-route-wittig", "u7-sy-route-aryl", "u7-sy-route-butanol", "u7-sy-route-imine",
    ]);
    // Progressively harder: never fewer taught steps than the one before.
    expect(routes.map((spec) => spec.intended.length)).toEqual([2, 3, 3, 3, 3, 4, 4, 4]);
    // Round 3 (critic): open length. No count is shown, one spare step is allowed, every route in that many accepted.
    for (const spec of routes) {
      expect(spec.open, spec.id).toBe(true);
      expect(spec.steps, spec.id).toBe(spec.intended.length + 1);
      expect(spec.prompt, spec.id).not.toMatch(/(two|three|four|five) steps/i);
      for (const s of spec.solutions) expect(gradeRoute(spec, s).reached, `${spec.id} ${s.join(" ")}`).toBe(true);
    }
    const byId = Object.fromEntries(routes.map((spec) => [spec.id, spec]));
    // An alkoxide takes the acetyl: O3, LiAlH4, CH3COCl is accepted as well as the NaBH4 route.
    const ozone = byId["u7-sy-route-ozone"]!;
    expect(ozone.solutions.map((s) => s.join(" "))).toEqual(expect.arrayContaining(["o3 nabh4 accl", "o3 lah accl", "o3 lah h3o accl"]));
    // A Wittig then ozonolysis can mask the ketone; an imine cannot, because LiAlH4 reduces its C=N.
    const protectRoutes = byId["u7-sy-route-protect"]!.solutions.map((s) => s.join(" "));
    expect(protectRoutes).toContain("ylide lah h3o o3");
    expect(protectRoutes.some((s) => s.startsWith("mea"))).toBe(false);
    expect(byId["u7-sy-route-wittig"]!.intended).toEqual(["hyd", "pcc", "ylide4"]);
    expect(byId["u7-sy-route-imine"]!.intended).toEqual(["etm", "h3o", "pcc", "mea"]);
    // Stopping short is not wrong, just not there yet.
    const short = gradeRoute(ozone, ["o3", "nabh4"]);
    expect(short.firstWrong).toBeNull();
    expect(short.reached).toBe(false);
    for (const spec of routes) {
      expect(spec.solutions.map((s) => s.join(" ")), spec.id).toContain(spec.intended.join(" "));
      const graded = gradeRoute(spec, spec.intended);
      expect(graded.reached, spec.id).toBe(true);
      expect(graded.steps.every((step) => step.ok), spec.id).toBe(true);
      expect(spec.noun, spec.id).toBe("molecule");
      // Every stored move out of a state carries a note when it makes nothing, so no ring wording from Unit 3 reaches a student.
      for (const moves of Object.values(spec.moves)) for (const move of Object.values(moves)) if (move.to.length === 0) expect(move.note, spec.id).toBeTruthy();
      const wrong = spec.reagents.find((r) => !spec.solutions.some((s) => s[0] === r.id))!;
      const bad = gradeRoute(spec, [wrong.id, ...spec.intended.slice(1)]);
      expect(bad.firstWrong, spec.id).toBe(0);
      expect(bad.steps.slice(1).every((step) => !step.checked), spec.id).toBe(true);
    }
    // Round 2 (critic, 5 Dec): with the ketone hidden the ester is still there, so a Grignard says it adds to
    // the ester, and Wolff-Kishner's hot KOH is refused on the keto ester rather than shown leaving the ester.
    const protect = routes[2]!;
    const acetal = Object.entries(protect.states).find(([, st]) => st.smiles === "COC(=O)CCC1(C)OCCO1")?.[0];
    expect(acetal).toBeDefined();
    expect(protect.moves[acetal!]?.["mem"]?.note).toMatch(/ester/);
    expect(protect.moves[acetal!]?.["mem"]?.to).toEqual([]);
    expect(protect.moves[protect.start]?.["wk"]?.to).toEqual([]);
    expect(protect.moves[protect.start]?.["wk"]?.note).toMatch(/KOH/);
    // Workup is its own step: the Grignard alone does not reach the alcohol in two.
    const grignard = routes[0]!;
    expect(gradeRoute(grignard, ["etm", "pcc"]).reached).toBe(false);
    // The aryl route makes its own Grignard with Mg in ether, and acid on that Grignard is refused.
    const aryl = byId["u7-sy-route-aryl"]!;
    expect(aryl.intended).toEqual(["br2", "mg", "acetone", "h3o"]);
    const rmgbr = Object.entries(aryl.states).find(([, st]) => st.smiles.includes("Mg"))?.[0];
    expect(rmgbr).toBeDefined();
    expect(aryl.moves[rmgbr!]?.["h3o"]?.to).toEqual([]);
    expect(aryl.moves[rmgbr!]?.["h3o"]?.note).toMatch(/alkane/);
    expect(gradeRoute(aryl, ["mg", "br2", "acetone", "h3o"]).firstWrong).toBe(0);
    // The protection brief no longer hands over the plan.
    const protectEntry = entries.find(([, e]) => e.item.kind === "route" && e.item.spec.id === "u7-sy-route-protect")?.[1];
    expect(protectEntry?.item.kind === "route" ? protectEntry.item.spec.brief : "").not.toMatch(/hide|protect|back at the end/i);
  });
});

describe("u7 open-length route view (round 3, 10 Dec 2026)", () => {
  it("shows no step count: one empty step to fill, and the count appears nowhere", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { RouteQuestion } = await import("../beats/route/RouteQuestion");
    const routes = entries.flatMap(([, entry]) => (entry.item.kind === "route" ? [entry.item.spec] : []));
    for (const spec of routes) {
      const html = renderToStaticMarkup(createElement(RouteQuestion, { spec, explanation: "x" }));
      expect(html.match(/data-route-step=/g)?.length, spec.id).toBe(1);
      expect(html, spec.id).toContain("Your route<");
      expect(html, spec.id).not.toMatch(/Your route, \d/);
    }
  });
});

describe("u7 section quizzes", () => {
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the map, in the plan's order, as quiz nodes on the main line", () => {
    const line = (PATHWAY_UNITS.find((unit) => unit.id === "u7")?.nodes ?? []).filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line).toEqual([
      "u7-mechanism", "u7-naming", "u7-grignard", "u7-hydride", "u7-faces", "u7-quiz-a",
      "u7-hydration", "u7-acetal", "u7-protect", "u7-quiz-b",
      "u7-imine", "u7-enamine", "u7-to-ch2", "u7-quiz-c",
      "u7-wittig", "u7-12v14", "u7-synthesis", "u7-quiz-d",
    ]);
    for (const id of order) {
      expect(pathwayNode(id)?.role, id).toBe("quiz");
      expect(pathwayNode(id)?.playable, id).toEqual({ kind: "beat", id });
    }
    // The plan's side quests hang where their content is taught.
    expect(pathwayNode("u7-cyanohydrin")?.after).toEqual(["u7-hydration"]);
    expect(pathwayNode("u7-ald-to-acid")?.after).toEqual(["u7-imine"]);
    expect(pathwayNode("u7-bv")?.after).toEqual(["u7-12v14"]);
  });

  it("play their own pool as one run, every item at level 2 or 3, with the plan's spaced items, ending on a drawing", () => {
    for (const id of order) {
      const run = practicePool(id).map((entry) => entry.id);
      expect([...run].sort(), id).toEqual((U7_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run, id).toContain(spaced);
      for (const entry of U7_POOLS[id] ?? []) {
        const levels = entry.item.kind === "mcq" || entry.item.kind === "draw" ? entry.item.beat.levels : [2];
        expect(Math.min(...levels), entry.id).toBeGreaterThanOrEqual(2);
        if (entry.item.kind === "mcq") expect(entry.item.beat.brief, entry.id).toBeUndefined();
      }
      expect((U7_POOLS[id] ?? []).at(-1)?.item.kind, id).toBe("draw");
    }
  });

  it("leave the acetal payoffs to u7-protect, after the Grignard and hydride lessons they lean on", () => {
    const ids = (node: string) => (U7_POOLS[node] ?? []).map((entry) => entry.id);
    expect(ids("u7-protect")).toEqual(expect.arrayContaining(["u7-pro-grignard", "u7-pro-ester"]));
    expect(ids("u7-grignard")).not.toContain("u7-pro-grignard");
    expect(ids("u7-hydride")).not.toContain("u7-pro-ester");
  });
});

describe("u7 boards and ladders", () => {
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));
  const ladders = entries.flatMap(([, entry]) => (entry.item.kind === "sort" ? [entry.item.content] : []));

  it("exist, so this block cannot pass vacuously", () => {
    expect(boards.length).toBe(2);
    expect(ladders.length).toBe(2);
  });

  it("explain every pairing on every board", () => {
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });

  it("draws every card of every ladder", () => {
    for (const content of ladders) {
      const drawn = U7_SORT_FIGURES[content.beat.id] ?? {};
      expect(Object.keys(drawn).sort(), content.beat.id).toEqual(content.beat.items.map((item) => item.id).sort());
    }
  });
});

describe("u7 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U7_OPTION_TILES[beat.id];
      if (tiles !== undefined) {
        const optionIds = beat.options.map((option) => option.id);
        expect(mcqOptionTiles(beat.id, optionIds), beat.id).not.toBeNull();
        expect(Object.keys(tiles).sort(), beat.id).toEqual([...optionIds].sort());
        const drawn = Object.values(tiles).map((tile) => JSON.stringify(tile.figure));
        expect(new Set(drawn).size, `${beat.id} draws two options the same`).toBe(drawn.length);
        for (const tile of Object.values(tiles)) expect(tile.name, beat.id).toBeTruthy();
      }
    }
  });

  it("keys no drawing to a beat that does not exist", () => {
    const ids = new Set(mcqs.map((beat) => beat.id));
    for (const key of [...Object.keys(U7_VISUALS), ...Object.keys(U7_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
  });

  it("draws something in every figure, inside the viewBox, with no zero length bond", () => {
    const figures = everyFigure();
    expect(figures.length).toBeGreaterThan(0);
    for (const { where, figure } of figures) {
      const marks = (figure.bonds?.length ?? 0) + (figure.labels?.length ?? 0);
      expect(marks, `${where} is empty`).toBeGreaterThan(0);
      for (const bond of figure.bonds ?? []) {
        for (const x of [bond.x1, bond.x2]) {
          expect(x, where).toBeGreaterThanOrEqual(0);
          expect(x, where).toBeLessThanOrEqual(FIGURE_WIDTH);
        }
        for (const y of [bond.y1, bond.y2]) {
          expect(y, where).toBeGreaterThanOrEqual(0);
          expect(y, where).toBeLessThanOrEqual(FIGURE_HEIGHT);
        }
        expect(Math.hypot(bond.x2 - bond.x1, bond.y2 - bond.y1), where).toBeGreaterThan(1);
      }
    }
  });

  it("never captions the question drawing with the right option's text", () => {
    for (const beat of mcqs) {
      const right = beat.options.find((option) => option.id === beat.correctOptionId)?.text.toLowerCase() ?? "";
      const visual = U7_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});
