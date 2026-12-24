/**
 * The scan around the engine: what the reader's reply is allowed to mean,
 * what RDKit lets through to the confirm screen, the request log, and the
 * promises the server files make (read as text: they are not deployed).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { acceptRead, fitWithin, parseReply, READER_ON, readPhoto } from "../sandbox/scan/reader";
import { loadRequests, logRequest, removeRequest } from "../sandbox/scan/requests";
import type { Chem } from "../sandbox/scan/types";
import { testChem } from "./sandboxScanChem";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

let chem: Chem;
beforeAll(async () => {
  chem = await testChem();
}, 60_000);

describe("the reader's reply", () => {
  it("is off until the owner turns it on, and makes no request while off", async () => {
    expect(READER_ON).toBe(false);
    expect(await readPhoto(new Blob(["not a picture"]))).toEqual({ kind: "off" });
  });

  it("maps each server answer to one outcome", () => {
    expect(parseReply(401, { ok: false, error: "not-signed-in" })).toEqual({ kind: "sign-in" });
    expect(parseReply(429, { ok: false, error: "quota", next: "2027-01-22" })).toEqual({ kind: "quota", next: "2027-01-22" });
    expect(parseReply(403, { ok: false, error: "blocked" })).toEqual({ kind: "blocked" });
    expect(parseReply(429, { ok: false, error: "misses", next: "2026-12-23" })).toEqual({ kind: "misses", next: "2026-12-23" });
    expect(parseReply(200, { ok: true, molecules: [], left: 3 })).toEqual({ kind: "nothing", left: 3 });
    expect(parseReply(200, { ok: true, molecules: [{ smiles: " CCO ", unsure: true }], left: 2 })).toEqual({ kind: "read", molecules: [{ smiles: "CCO", unsure: true }], left: 2 });
  });

  it("treats anything else as a failure, never as molecules", () => {
    for (const body of [null, "CCO", { ok: true }, { ok: true, molecules: "CCO" }, { ok: false, molecules: [{ smiles: "CCO" }] }, { molecules: [{ smiles: "CCO" }] }]) {
      expect(parseReply(200, body).kind, JSON.stringify(body)).toBe("failed");
    }
    // Entries that are not a SMILES string are dropped, not passed on.
    expect(parseReply(200, { ok: true, molecules: [{ smiles: 5 }, null, { smiles: "" }], left: null })).toEqual({ kind: "nothing", left: null });
  });

  it("scales a large photo down and never scales a small one up", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1568, height: 1176 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 0)).toEqual({ width: 0, height: 0 });
  });
});

describe("RDKit decides what reaches the confirm screen", () => {
  it("drops what is not a molecule and counts it", () => {
    const { accepted, dropped } = acceptRead(chem, [
      { smiles: "CC[C@@H](C)Br", unsure: false },
      { smiles: "C1CC", unsure: false },
      { smiles: "the product is 2-butanol", unsure: true },
    ]);
    expect(accepted).toEqual([{ smiles: chem.canonical("CC[C@@H](C)Br"), unsure: false }]);
    expect(dropped).toBe(2);
  });

  it("splits two molecules written as one, and keeps the reader's doubt on each", () => {
    const { accepted, dropped } = acceptRead(chem, [{ smiles: "CCBr.[OH-]", unsure: true }]);
    expect(accepted.map((m) => m.smiles)).toEqual([chem.canonical("CCBr"), chem.canonical("[OH-]")]);
    expect(accepted.every((m) => m.unsure)).toBe(true);
    expect(dropped).toBe(0);
  });

  it("drops a counter-ion, reads a salt as its anion, and hands a drawn condition back as a condition", () => {
    const { accepted, dropped, conditions } = acceptRead(chem, [
      { smiles: "[Na+].[C-]#N", unsure: false },
      { smiles: "O[Na]", unsure: true },
      { smiles: "[Na+].[BH4-]", unsure: false },
    ]);
    expect(accepted).toEqual([
      { smiles: "[C-]#N", unsure: false },
      { smiles: "[OH-]", unsure: true },
    ]);
    expect(conditions).toEqual(["nabh4"]);
    expect(dropped).toBe(0);
  });

  it("keeps a wedge the student drew, so the confirm screen shows what was drawn", () => {
    expect(acceptRead(chem, [{ smiles: "C[C@H](O)CC", unsure: false }]).accepted[0]!.smiles).toMatch(/@/);
  });
});

describe("the request log", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it("keeps one request per set of molecules, newest time", () => {
    const store = memory();
    expect(logRequest(["CCO", "CCN"], "no-rule", new Date("2026-12-22T01:00:00Z"), store)).toBe(true);
    expect(logRequest(["CCN", "CCO"], "no-rule", new Date("2026-12-22T02:00:00Z"), store)).toBe(true);
    expect(loadRequests(store)).toEqual([{ at: "2026-12-22T02:00:00.000Z", molecules: ["CCN", "CCO"], reason: "no-rule" }]);
  });

  it("keeps the newest 50", () => {
    const store = memory();
    for (let i = 0; i < 60; i++) logRequest(["C".repeat(i + 1)], "no-rule", new Date(2026, 11, 22, 0, i), store);
    const kept = loadRequests(store);
    expect(kept.length).toBe(50);
    expect(kept[49]!.molecules).toEqual(["C".repeat(60)]);
  });

  it("keeps the named conditions with a request, and takes one off the list", () => {
    const store = memory();
    logRequest(["CCO"], "condition", new Date("2026-12-22T01:00:00Z"), store, ["pcc"]);
    logRequest(["CCO"], "no-rule", new Date("2026-12-22T02:00:00Z"), store);
    // The same molecule under another condition is another request.
    expect(loadRequests(store).map((r) => r.conditions ?? [])).toEqual([["pcc"], []]);
    expect(removeRequest("2026-12-22T01:00:00.000Z", store).length).toBe(1);
    expect(removeRequest(null, store)).toEqual([]);
  });

  it("says it did not save when the browser will not store", () => {
    expect(logRequest(["CCO"], "no-rule", new Date(), null)).toBe(false);
    const full = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(logRequest(["CCO"], "no-rule", new Date(), full)).toBe(false);
    expect(loadRequests({ getItem: () => "not json", setItem: () => undefined })).toEqual([]);
  });
});

describe("the server files (not deployed, read as text)", () => {
  const fn = read("supabase/functions/scan-molecules/index.ts");
  const sql = read("supabase/migrations/20261222120000_scan_usage.sql");

  it("the function uses the model the owner named, a key from the server's environment, and the caller's own token", () => {
    expect(fn).toContain('const MODEL = "claude-opus-5-5"');
    expect(fn).toContain('Deno.env.get("ANTHROPIC_API_KEY")');
    expect(fn).not.toMatch(/VITE_[A-Z]/);
    expect(fn).not.toMatch(/sk-ant-/);
    expect(fn).toContain("auth.getUser()");
    // The user id comes from the token, never from the request body.
    expect(fn).not.toMatch(/body\??\.user/);
  });

  it("the function spends a scan before the model is called and gives it back when nothing was read", () => {
    expect(fn.indexOf('rpc("scan_spend"')).toBeGreaterThan(0);
    expect(fn.indexOf('rpc("scan_spend"')).toBeLessThan(fn.indexOf("await readPicture("));
    expect(fn.indexOf('rpc("scan_refund"')).toBeGreaterThan(fn.indexOf("await readPicture("));
    // It gives back the scan this request spent, by id, never "the newest one".
    expect(fn).toContain("p_usage: row.usage_id");
    expect(sql).toMatch(/where id = p_usage and user_id = p_user and counted/);
    expect(sql).not.toMatch(/order by u\.at desc limit 1/);
  });

  it("blank pictures are not free forever: a daily cap on scans that were given back", () => {
    expect(sql).toMatch(/miss_cap\s+constant integer := 5/);
    expect(sql).toMatch(/not u\.counted and u\.at >= now\(\) - interval '24 hours'/);
    expect(sql.indexOf("misses >= miss_cap")).toBeLessThan(sql.indexOf("if p_pro then"));
    expect(fn).toContain('row.reason === "misses"');
  });

  it("the exam switch is a table staff write and the function reads, and it fails closed", () => {
    expect(sql).toContain("create table public.scan_pause");
    expect(sql).toContain("alter table public.scan_pause enable row level security");
    expect(sql.match(/create policy "scan_pause_[a-z_]+" on public\.scan_pause[^;]*is_staff\(\)/g)!.length).toBe(3);
    expect(sql).not.toMatch(/grant[^;]*update[^;]*on public\.scan_pause/);
    expect(fn).toContain('.from("scan_pause")');
    expect(fn).toMatch(/scan_pause read failed[\s\S]{0,80}return true/);
    expect(fn.indexOf("await isPaused(")).toBeLessThan(fn.indexOf('rpc("scan_spend"'));
  });

  it("the function never stores the picture", () => {
    expect(fn).not.toMatch(/\.storage\b/);
    expect(fn).not.toMatch(/console\.(log|error)\([^)]*\b(image|data)\b/);
    expect(fn).not.toMatch(/insert\(/);
  });

  it("the migration turns on RLS, lets a student read only their own rows and write nothing", () => {
    for (const table of ["scan_quota", "scan_usage"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
      expect(sql).toContain(`grant select on public.${table} to authenticated`);
      expect(sql).not.toMatch(new RegExp(`grant[^;]*(insert|update|delete)[^;]*on public\\.${table} to authenticated`));
    }
    // The two student tables have one policy each and both are read-only. (The row lock inside scan_spend also reads "for update"; that is not a policy.)
    const studentPolicies = sql.match(/create policy[^;]*on public\.scan_(quota|usage)[^;]*/g)!;
    expect(studentPolicies.length).toBe(2);
    for (const policy of studentPolicies) expect(policy).toMatch(/for select to authenticated/);
  });

  it("the migration keeps the spend functions away from the browser and holds the owner's numbers", () => {
    expect(sql).toMatch(/revoke all on function public\.scan_spend\(uuid, boolean\) from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on function public\.scan_refund\(uuid, uuid, text\) from public, anon, authenticated/);
    expect(sql).toContain("default 3 check (balance between 0 and 9)");
    expect(sql).toContain("least(9, q.balance + 3 * months)");
    expect(sql).toContain("for update");
  });
});

describe("the page", () => {
  const page = read("src/game/sandbox/scan/ScanMode.tsx");

  it("offers the camera and the image file, and only names three results", () => {
    expect(page).toContain('capture="environment"');
    expect(page.match(/accept="image\/\*"/g)!.length).toBe(2);
    expect(page).toContain("Not in our database yet");
    expect(page).toContain("No reaction");
  });

  it("keeps the picture beside the board, lets it zoom, and names links for what they open", () => {
    expect(page).toMatch(/<BoardSheet[\s\S]{0,120}photo=\{photo\}/);
    expect(page).toContain('aria-label="Zoom in"');
    expect(page).toContain("Practice this reaction");
    expect(page).toMatch(/kind === "arrows" \? "Practice the arrows"/);
    const css = read("src/game/sandbox/scan/scan.css");
    expect(css).toMatch(/\.scan-sheet--photo \.scan-sheet__body \{\s*display: grid/);
    // The dock has a solid ground, not a fade.
    expect(css).toMatch(/\.scan__dock \{[^}]*background: var\(--bb-background\);/);
  });

  it("always offers a way out of the question, a way back, and an undo", () => {
    expect(page).toContain("None of these");
    expect(page).toContain("Back to the choices");
    expect(page).toContain('addEventListener("popstate"');
    expect(page.match(/setUndo\(\{ line:/g)!.length).toBeGreaterThanOrEqual(3);
    expect(page).toContain("Your requests");
    expect(page).toMatch(/Only the first \$\{MAX_MOLECULES\} molecules are kept/);
  });

  it("loads the board and RDKit on demand, not with the page", () => {
    expect(page).not.toMatch(/from "ketcher|DrawEditor"/);
    expect(read("src/game/sandbox/scan/surface.ts")).toContain('lazy(() => import("./BoardSurface"))');
    expect(read("src/game/sandbox/scan/rdkit.ts")).not.toMatch(/^import .*@rdkit/m);
    expect(read("src/game/sandbox/SandboxPage.tsx")).toContain('lazy(() => import("./scan/ScanMode"))');
  });

  it("has no exclamation marks in what a student reads", () => {
    for (const file of ["ScanMode.tsx", "react.ts", "reader.ts"]) {
      const strings = read(`src/game/sandbox/scan/${file}`).match(/"[^"\n]*[a-z]+ [a-z]+ [a-z]+[^"\n]*"|>[^<>{}=\n]+</g) ?? [];
      for (const s of strings) expect(s, `${file}: ${s}`).not.toContain("!");
    }
  });
});
