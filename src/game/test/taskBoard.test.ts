import { describe, expect, it } from "vitest";
import { nextTask, nudgeTask, placeTask, SEED_TASKS } from "../admin/TaskBoard";

const ids = (c: string) => SEED_TASKS.filter((t) => t.column === c).map((t) => t.id);

describe("task board ordering", () => {
  it("drops a card before another, in another column", () => {
    const out = placeTask(SEED_TASKS, "t2", "doing", "t9");
    const doing = out.filter((t) => t.column === "doing").map((t) => t.id);
    expect(doing.indexOf("t2")).toBe(doing.indexOf("t9") - 1);
  });
  it("drops last when there is no target", () => {
    const out = placeTask(SEED_TASKS, "t2", "done", null);
    expect(out.filter((t) => t.column === "done").at(-1)!.id).toBe("t2");
    expect(out.length).toBe(SEED_TASKS.length);
  });
  it("nudges inside a column and stops at the ends", () => {
    const first = ids("todo")[0]!;
    expect(nudgeTask(SEED_TASKS, first, -1).map((t) => t.id)).toEqual(SEED_TASKS.map((t) => t.id));
    const out = nudgeTask(SEED_TASKS, first, 1).filter((t) => t.column === "todo").map((t) => t.id);
    expect(out[1]).toBe(first);
  });
  it("gives every seed card a number", () => {
    expect(SEED_TASKS.every((t) => typeof t.num === "number")).toBe(true);
  });
  it("picks the most urgent To do card as next, first among equals", () => {
    expect(nextTask(SEED_TASKS)!.id).toBe("t4");
    const out = SEED_TASKS.map((t) => (t.id === "t4" ? { ...t, column: "done" as const } : t));
    expect(nextTask(out)!.id).toBe("t3");
    expect(nextTask([])).toBeNull();
  });
});

import { RETIRED_SEEDS, withNewSeeds } from "../admin/TaskBoard";
import { PROJECTS, nodeStatus, projectProgress } from "../admin/gauntletProjects";

describe("new seed cards", () => {
  it("adds only seeds this browser has not seen, with fresh numbers, and never brings back a deleted one", () => {
    const old = SEED_TASKS.slice(0, 21).filter((t) => t.id !== "t5");
    const seen = SEED_TASKS.slice(0, 21).map((t) => t.id);
    const out = withNewSeeds(old, seen);
    expect(out.tasks.some((t) => t.id === "t5")).toBe(false);
    // t27 is retired (KAN-83 replaced it on 12 Nov), so nine of t22 to t31 arrive.
    expect(out.tasks.filter((t) => t.id > "t21" && /^t(2[2-9]|3\d)$/.test(t.id))).toHaveLength(9);
    expect(new Set(out.tasks.map((t) => t.num)).size).toBe(out.tasks.length);
  });
  it("puts the Jira cards on a saved board once and takes the cards they replaced off it", () => {
    const saved = SEED_TASKS.filter((t) => /^t\d+$/.test(t.id));
    const out = withNewSeeds(saved, saved.map((t) => t.id));
    // 30 from 12 Nov, less KAN-81 (now d54), plus the 42 other non-epic Jira items added 16 Dec.
    expect(out.tasks.filter((t) => t.id.startsWith("kan-"))).toHaveLength(71);
    expect(out.tasks.every((t) => !t.id.startsWith("kan-") || t.title.startsWith(t.id.toUpperCase() + " "))).toBe(true);
    expect(out.tasks.some((t) => RETIRED_SEEDS.has(t.id))).toBe(false);
    // A Jira card he deleted stays deleted.
    const again = withNewSeeds(out.tasks.filter((t) => t.id !== "kan-79"), out.seeded);
    expect(again.tasks.some((t) => t.id === "kan-79")).toBe(false);
  });
});

describe("gauntlet projects", () => {
  const st = (p: { status: "todo" | "doing" | "done" | "stuck" }) => p.status;
  it("lists the overnight run as a project with the audit and three waves as nodes", () => {
    const run = PROJECTS.find((p) => p.id === "overnight-units")!;
    expect(run.nodes.map((n) => n.id)).toEqual(["audit", "wave-1", "wave-2", "wave-3"]);
    expect(projectProgress(run, st).total).toBe(15);
  });
  it("marks a node doing once any piece starts, stuck on an open gap, done when all won", () => {
    const [audit, , , ] = PROJECTS.find((p) => p.id === "overnight-units")!.nodes;
    expect(nodeStatus(audit!, st)).toBe("doing");
    expect(nodeStatus({ ...audit!, pieces: audit!.pieces.map((p) => ({ ...p, status: "done" as const })) }, st)).toBe("done");
    expect(nodeStatus(PROJECTS.find((p) => p.id === "owner-rules-oct-29")!.nodes[1]!, st)).toBe("stuck");
  });
});

import { topTasks, type Task } from "../admin/TaskBoard";

describe("topTasks, the admin home's short list", () => {
  const t = (id: string, column: Task["column"], pri?: Task["pri"]): Task => ({ id, title: id, label: "Admin", column, due: null, pri });
  const all = [t("a", "todo", 3), t("b", "todo", 1), t("c", "todo"), t("d", "todo", 1), t("e", "doing"), t("f", "done"), t("g", "done")];
  it("lists To do by priority, ties in board order, leaving out the Next up card", () => {
    expect(topTasks(all, "todo", 5, "b").map((x) => x.id)).toEqual(["d", "a", "c"]);
  });
  it("caps the list and shows Done newest first", () => {
    expect(topTasks(all, "todo", 2).map((x) => x.id)).toEqual(["b", "d"]);
    expect(topTasks(all, "done", 5).map((x) => x.id)).toEqual(["g", "f"]);
  });
});

import { SEED_MOVES, withMoves } from "../admin/TaskBoard";

describe("status moves from Claude", () => {
  it("applies each move once, then leaves the owner's own drags alone", () => {
    const m = SEED_MOVES[0]!;
    const board = SEED_TASKS.map((t) => (t.id === m.id ? { ...t, column: "todo" as const } : t));
    const first = withMoves(board, []);
    expect(first.tasks.find((t) => t.id === m.id)!.column).toBe(m.column);
    const dragged = first.tasks.map((t) => (t.id === m.id ? { ...t, column: "doing" as const } : t));
    expect(withMoves(dragged, first.applied).tasks.find((t) => t.id === m.id)!.column).toBe("doing");
  });
  it("every move names a real seed card", () => {
    expect(SEED_MOVES.every((m) => SEED_TASKS.some((t) => t.id === m.id))).toBe(true);
  });
});

import { noteFor, ownerClass, OWNER_TINTS, SEED_RENAMES, withRenames } from "../admin/TaskBoard";

describe("title updates from Claude", () => {
  const r = SEED_RENAMES.find((x) => x.id === "t1")!;
  const now = SEED_TASKS.find((t) => t.id === "t1")!.title;
  const oldBoard = SEED_TASKS.map((t) => (t.id === "t1" ? { ...t, title: r.from } : t));
  it("gives a card still showing an old seed title the new one, once", () => {
    const first = withRenames(oldBoard, []);
    expect(first.tasks.find((t) => t.id === "t1")!.title).toBe(now);
    expect(first.applied).toEqual(SEED_RENAMES.map((x) => x.key));
    // The owner later types the old wording back in: an applied update never runs again.
    const retyped = first.tasks.map((t) => (t.id === "t1" ? { ...t, title: r.from } : t));
    expect(withRenames(retyped, first.applied).tasks.find((t) => t.id === "t1")!.title).toBe(r.from);
  });
  it("leaves a title the owner typed himself", () => {
    const mine = SEED_TASKS.map((t) => (t.id === "t1" ? { ...t, title: "My own words" } : t));
    expect(withRenames(mine, []).tasks.find((t) => t.id === "t1")!.title).toBe("My own words");
  });
  it("every update names a live seed card, has its own key, and starts from a different title", () => {
    expect(new Set(SEED_RENAMES.map((x) => x.key)).size).toBe(SEED_RENAMES.length);
    for (const x of SEED_RENAMES) {
      const s = SEED_TASKS.find((t) => t.id === x.id);
      expect(s, x.id).toBeDefined();
      expect(RETIRED_SEEDS.has(x.id)).toBe(false);
      expect(x.from).not.toBe(s!.title);
    }
  });
});

describe("what each card is for", () => {
  it("every live seed card has a one-line note, and short title", () => {
    for (const t of SEED_TASKS.filter((x) => !RETIRED_SEEDS.has(x.id))) {
      expect(t.note, t.id).toBeTruthy();
      expect(t.note!.includes("\n"), t.id).toBe(false);
      // No em dashes in board text (house writing rules).
      expect(/—/.test(t.title + t.note!), t.id).toBe(false);
      // About eight words, plus the Jira key on a KAN card.
      expect(t.title.replace(/^KAN-\d+ /, "").split(/\s+/).length, t.id).toBeLessThanOrEqual(9);
    }
  });
  it("reads the note from the seed by id, so a shared-board card with no note still shows it", () => {
    expect(noteFor({ id: "t1" })).toBe(SEED_TASKS.find((t) => t.id === "t1")!.note);
    expect(noteFor({ id: "t999", note: "typed" })).toBe("typed");
    expect(noteFor({ id: "t999" })).toBeUndefined();
  });
  it("puts every Jira item on the board once, with its key in the title", () => {
    const kan = SEED_TASKS.filter((t) => t.id.startsWith("kan-") && !RETIRED_SEEDS.has(t.id));
    expect(kan.every((t) => t.title.startsWith(t.id.toUpperCase() + " "))).toBe(true);
    expect(new Set(kan.map((t) => t.id)).size).toBe(kan.length);
    // KAN-81 lives on as d54, Continue as guest.
    expect(SEED_TASKS.find((t) => t.id === "d54")!.title.startsWith("KAN-81 ")).toBe(true);
  });
  it("marks Kai's items with no owner and says whose they are", () => {
    const kai = SEED_TASKS.filter((t) => t.note?.startsWith("Kai's (team plan)"));
    expect(kai.length).toBeGreaterThan(0);
    expect(kai.every((t) => t.owner === undefined)).toBe(true);
  });
});

describe("owner tints", () => {
  it("tints Andrew's and Ryan's cards and leaves Claude's and unowned cards plain", () => {
    expect(ownerClass("Andrew")).toBe(" is-andrew");
    expect(ownerClass("Ryan")).toBe(" is-ryan");
    expect(ownerClass("Claude")).toBe("");
    expect(ownerClass(undefined)).toBe("");
    expect(OWNER_TINTS.map((o) => o.owner)).toEqual(["Andrew", "Ryan", "Claude"]);
  });
});
