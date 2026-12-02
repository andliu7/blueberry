/**
 * Staff see the path unlocked (owner, 9 Nov). Pinned: it is a drawing rule
 * only. A member's status passes through untouched, staff get every written
 * stop open, nothing done or current moves, an unwritten stop stays shut, and
 * the file can reach neither progress nor the server.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { pathStatus } from "../tabs/pathway/sectionStarts";
import { openForStaff } from "../admin/staffUnlock";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(here, rel), "utf8");
const fresh = pathStatus(PATHWAY_UNITS, []);

describe("staff see the path unlocked", () => {
  it("a fresh student has locked stops with content, so the rule has something to open", () => {
    const locked = [...fresh.status.nodes.values()].filter((n) => n.state === "locked" && !n.queued);
    expect(locked.length).toBeGreaterThan(0);
  });

  it("hands a member back the very same status", () => {
    expect(openForStaff("member", fresh)).toBe(fresh);
  });

  it.each(["admin", "owner"] as const)("opens every written stop for %s and holds none behind a review", (role) => {
    const seen = openForStaff(role, fresh);
    for (const [id, node] of seen.status.nodes) {
      if (!node.queued) expect(node.state, id).not.toBe("locked");
    }
    expect(seen.gatedBy.size).toBe(0);
  });

  it("changes nothing but locked to open: done, current and unwritten stops stay as the journal has them", () => {
    const seen = openForStaff("owner", fresh);
    for (const [id, before] of fresh.status.nodes) {
      const after = seen.status.nodes.get(id)!;
      if (before.state === "locked" && !before.queued) expect(after.state, id).toBe("open");
      else expect(after, id).toEqual(before);
    }
    expect(seen.status.currentNodeId).toBe(fresh.status.currentNodeId);
    expect(seen.status.doneCount).toBe(fresh.status.doneCount);
  });

  it("is a view, never a grant: it imports nothing that writes or reaches the server", () => {
    const imports = read("../admin/staffUnlock.ts")
      .split("\n")
      .filter((line) => /^\s*import\b|from\s+["']/.test(line))
      .join("\n");
    expect(imports).not.toMatch(/app\/progress|@\/lib\/supabase|@\/lib\/billing|\/chest|journal|localStorage/);
    expect(imports).not.toMatch(/import (?!type )[^;]*pathway/);
  });

  it("is applied where the pathway reads its lock state, from the profile role", () => {
    const tab = read("../tabs/pathway/PathwayTab.tsx");
    expect(tab).toMatch(/const \{ role \} = useAuth\(\);\s*const base = useMemo\(\(\) => openForStaff\(role, pathStatus\(/);
  });
});
