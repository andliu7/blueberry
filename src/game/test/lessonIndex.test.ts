/**
 * Reaction lessons in search (design: documentation/designs/reaction-lessons.md, steps 6 to 8). Nothing here counts
 * lessons: the list is generated and grows whenever a mechanism is added. Rerun scripts/gen_lesson_index.py when the
 * first block fails.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import catalogue from "../../../documentation/designs/reaction-catalogue.json";
import { parseHash } from "../app/routes";
import { pathwayNode } from "../demo/pathwayMap";
import { WATCH_INDEX } from "../pathway-sheet/watchIndex.generated";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { thumbScene } from "../sandbox/MechanismMode";
import { LESSON_ROWS, LESSON_UNITS } from "../tabs/search/lessonIndex.generated";
import { closestNames, editDistance, foldName, hrefForRow, markFor, searchLessons, shelfGroups, watchHrefForRow } from "../tabs/search/lessonSearch";
import { LESSON_SYNONYMS } from "../tabs/search/lessonSynonyms";
import { unpackScene } from "../tabs/search/lessonThumb";
import { LESSON_THUMBS } from "../tabs/search/lessonThumbs.generated";
import { clearRecent, readRecent, RECENT_KEY, RECENT_MAX, rememberSearch, withRecent } from "../tabs/search/recentSearches";

const CATALOGUE_IDS = new Set((catalogue as { reactions: { id: string }[] }).reactions.map((r) => r.id));
const find = (q: string) => searchLessons(LESSON_ROWS, q).map((m) => m.row.id);

describe("the generated list", () => {
  it("has every lesson with a reaction to watch, and every sandbox reaction, with today's titles and step counts", () => {
    const byNode = new Map(LESSON_ROWS.filter((r) => r.node !== null).map((r) => [r.node, r]));
    for (const [node, w] of Object.entries(WATCH_INDEX)) expect(byNode.get(node)?.steps, `${node}: rerun gen_lesson_index.py`).toBe(w.steps);
    const listed = new Set(LESSON_ROWS.flatMap((r) => r.mechs));
    for (const m of SANDBOX_MECHANISMS) expect(listed.has(m.id), `${m.id}: rerun gen_lesson_index.py`).toBe(true);
    for (const r of LESSON_ROWS) {
      if (r.node === null) continue;
      const node = pathwayNode(r.node);
      expect(node?.title, r.id).toBe(r.title);
      expect(node?.role, r.id).not.toBe("quiz");
      expect(node?.playable !== undefined || r.steps !== null, r.id).toBe(true);
    }
  });

  it("every row is its own, opens a real place, and names real catalogue rows", () => {
    expect(new Set(LESSON_ROWS.map((r) => r.id)).size).toBe(LESSON_ROWS.length);
    for (const r of LESSON_ROWS) {
      const to = parseHash(hrefForRow(r));
      if (r.node === null) expect(to).toEqual({ kind: "sandbox", mode: "mechanism", id: r.mechs[0] });
      else {
        expect(to).toEqual({ kind: "tab", tab: "pathway", rest: [] });
        expect(hrefForRow(r)).toContain(`node=${r.node}`);
      }
      expect(watchHrefForRow(r) !== null, r.id).toBe(r.node !== null && WATCH_INDEX[r.node] !== undefined);
      expect(LESSON_UNITS.some((u) => u.id === r.unit), r.id).toBe(true);
      for (const id of r.catalogue) expect(CATALOGUE_IDS.has(id), `${r.id} ${id}`).toBe(true);
    }
  });

  it("draws a sandbox reaction exactly as the sandbox list does", () => {
    for (const r of LESSON_ROWS.filter((x) => x.node === null)) {
      const own = thumbScene(SANDBOX_MECHANISMS.find((m) => m.id === r.mechs[0])!);
      const ours = unpackScene(LESSON_THUMBS[r.id]!);
      expect(ours.atoms.map((a) => [a.el, a.charge0, a.lp0, a.h])).toEqual(own.atoms.map((a) => [a.el, a.charge0, a.lp0, a.h]));
      expect(ours.bonds.map((b) => b.order0)).toEqual(own.bonds.filter((b) => b.order0 > 0).map((b) => b.order0));
    }
    expect(LESSON_ROWS.filter((r) => r.drawn).map((r) => r.id).sort()).toEqual(Object.keys(LESSON_THUMBS).sort());
  });

  it("loads only with the search page", () => {
    const root = resolve(__dirname, "..");
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : []));
    const outside = files(root).filter((f) => !/[\\/](test|search)[\\/]/.test(f));
    for (const f of outside) {
      const text = readFileSync(f, "utf-8");
      expect(/^import[^;]*search\/(SearchTab|Lessons|lesson\w+)(\.\w+)?"/m.test(text), f).toBe(false);
    }
  });
});

describe("nicknames", () => {
  it("each names real catalogue rows and leads to a lesson", () => {
    for (const s of LESSON_SYNONYMS) {
      for (const id of s.rows) expect(CATALOGUE_IDS.has(id), id).toBe(true);
      for (const word of s.words) expect(find(word).length, word).toBeGreaterThan(0);
    }
  });
});

describe("finding a lesson", () => {
  it("by its name, however it is written", () => {
    expect(find("aldol").slice(0, 2)).toEqual(["u9-aldol", "u9-aldol-cond"]);
    expect(find("aldol")).toEqual(expect.arrayContaining(["u9-crossed", "u9-intra"]));
    for (const q of ["SN2", "sn 2", "Sn2", "Sₙ2"]) expect(find(q), q).toContain("sandbox-sn2");
    expect(find("SN2")[0]).toBe("sandbox-sn2");
    expect(find("grignard")[0]).toBe("u7-grignard");
    expect(find("RMgBr")).toContain("u7-grignard");
    expect(find("michael")[0]).toBe("u9-michael");
    expect(find("diels alder")).toEqual(find("Diels–Alder"));
    expect(find("alpha halogenation")).toContain("u9-halo-acid");
    expect(find("clemmensen")).toContain("u7-to-ch2");
  });
  it("by the whole reagent, and never by part of one", () => {
    expect(find("NaBH4")[0]).toBe("u7-hydride");
    expect(find("nabh4")).toEqual(find("NaBH₄"));
    expect(find("H2").every((id) => LESSON_ROWS.find((r) => r.id === id)!.tokens.includes("H2"))).toBe(true);
  });
  it("by class from the start of a word, so amine is not an enamine", () => {
    const amine = searchLessons(LESSON_ROWS, "amine").filter((m) => m.matchedOn.includes("class"));
    for (const m of amine) expect(m.row.classes.some((c) => ` ${c}`.includes(" amine")), m.row.id).toBe(true);
  });
  it("two letters match whole words, so E1 is not the E1cB", () => {
    expect(find("E1")[0]).toBe("sandbox-e1");
    expect(find("E1")).not.toContain("u9-aldol-cond");
  });
  it("finds nothing for nothing", () => {
    for (const q of ["", " ", "a", "qwxz", "???"]) expect(find(q), q).toEqual([]);
  });
});

describe("a slip of the finger", () => {
  it("counts a swap as one", () => {
    expect(editDistance("micheal", "michael", 2)).toBe(1);
    expect(editDistance("aldol", "aldol", 2)).toBe(0);
    expect(editDistance("aldol", "acetal", 1)).toBe(2);
  });
  it("offers the nearest name, and nothing for nonsense or a short word", () => {
    for (const [typed, meant] of [["micheal", "michael"], ["grignrad", "grignard"], ["canizzaro", "cannizzaro"], ["wiliamson", "williamson"]] as const) {
      expect(find(typed), typed).toEqual([]);
      const offered = closestNames(LESSON_ROWS, typed);
      expect(offered.map(foldName), typed).toContain(meant);
      for (const name of offered) expect(find(name).length, name).toBeGreaterThan(0);
    }
    expect(closestNames(LESSON_ROWS, "qwxzvv")).toEqual([]);
    expect(closestNames(LESSON_ROWS, "SN3")).toEqual([]);
  });
});

describe("the shelf", () => {
  it("shows every row once, by unit, and one unit alone", () => {
    const all = shelfGroups(LESSON_ROWS, LESSON_UNITS, null);
    expect(all.flatMap((g) => g.rows)).toEqual(LESSON_ROWS);
    for (const g of all) expect(g.rows.length, g.unit.id).toBeGreaterThan(0);
    const one = shelfGroups(LESSON_ROWS, LESSON_UNITS, "u9");
    expect(one).toHaveLength(1);
    expect(one[0]!.rows.every((r) => r.unit === "u9")).toBe(true);
  });
  it("marks the best thing done", () => {
    const row = LESSON_ROWS.find((r) => r.node === "u9-michael")!;
    const mech = (status: "done" | "watched") => ({ v: 1 as const, byId: { [row.mechs[0]!]: { status, at: 1 } } });
    const none = { v: 1 as const, byId: {} };
    expect(markFor(row, new Set(), none)).toBeNull();
    expect(markFor(row, new Set(), mech("watched"))).toBe("Watched");
    expect(markFor(row, new Set(), mech("done"))).toBe("Arrows drawn");
    expect(markFor(row, new Set(["u9-michael"]), mech("watched"))).toBe("Done");
  });
});

describe("recent searches", () => {
  const box = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };
  it("keeps the newest few, once each, and clears", () => {
    const s = box();
    for (const q of ["aldol", "SN2", "PCC", "LDA", "michael", " Aldol "]) rememberSearch(q, s);
    expect(readRecent(s)).toEqual(["Aldol", "michael", "LDA", "PCC", "SN2"]);
    expect(readRecent(s).length).toBeLessThanOrEqual(RECENT_MAX);
    expect(clearRecent(s)).toEqual([]);
    expect(readRecent(s)).toEqual([]);
  });
  it("leaves out one letter and a pasted page, and reads a broken record as empty", () => {
    expect(withRecent(["PCC"], "a")).toEqual(["PCC"]);
    expect(withRecent(["PCC"], "x".repeat(200))).toEqual(["PCC"]);
    const s = box();
    s.setItem(RECENT_KEY, "{not json");
    expect(readRecent(s)).toEqual([]);
    s.setItem(RECENT_KEY, '[1,"PCC",null]');
    expect(readRecent(s)).toEqual(["PCC"]);
  });
});
