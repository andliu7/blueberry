/**
 * Joining a class (owner, 25 Dec 2026): code cleaning, what the server's rows
 * turn into, the words for every refusal, the member order, the addresses, and
 * the made-up classes staying out of a build. The screens' states are driven in
 * classroomsSheet.test.ts, the database rules in supabase/rls-tests/classrooms_join.sql.
 */

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { labelForRoute } from "@/lib/useDocumentTitle";
import { barItemOf, hrefForClasses, hrefForJoin, parseHash } from "../app/routes";
import { readClassPage, readMyClass, readPreview, whyFrom, type Member } from "../classes/client";
import { badCodeChar, classmatesSee, cleanCode, CODE_ALPHABET, CODE_LENGTH, inviteLink, isWholeCode, JOIN_NOTE, rosterRows, secondName, shownName, teacherSees, WHY_NOTE } from "../classes/model";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const missedMigration = read(`supabase/migrations/${readdirSync(new URL("../../../supabase/migrations", import.meta.url)).find((f) => f.endsWith("_class_most_missed.sql"))}`);
const migration = read(`supabase/migrations/${readdirSync(new URL("../../../supabase/migrations", import.meta.url)).find((f) => f.endsWith("_classrooms_join.sql"))}`);

describe("the code a student types", () => {
  it.each([
    ["k7qxm2p", "K7QXM2P"],
    [" K7Q-XM2P ", "K7QXM2P"],
    ["K7QXM2PZZ", "K7QXM2P"],
    ["Join us with K7QXM2P, see you Monday", "K7QXM2P"],
    [inviteLink("K7QXM2P", "https://blueberry.test/"), "K7QXM2P"],
    ["https://blueberry.test/?join=k7qxm2p#/app/feed", "K7QXM2P"],
    ["", ""],
  ])("%s", (raw, clean) => {
    expect(cleanCode(raw)).toBe(clean);
  });

  it("names a character no code has, before a try is spent on it", () => {
    expect(badCodeChar("K7O")).toBe("O");
    expect(badCodeChar("K7Q")).toBeNull();
    expect(isWholeCode("K7QXM2P")).toBe(true);
    expect(isWholeCode("K7QXM2")).toBe(false);
    expect(isWholeCode("K7QXM20")).toBe(false);
  });

  it("uses the same letters and length as the migration", () => {
    expect(migration).toContain(`alphabet constant text := '${CODE_ALPHABET}'`);
    expect(migration).toContain(`'^[${CODE_ALPHABET}]{${CODE_LENGTH}}$'`);
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });
});

describe("what the server's rows turn into", () => {
  it("reads a preview, and treats blank names as no name", () => {
    expect(readPreview({ status: "ok", class_id: "c1", class_name: "Orgo", class_term: "", teacher_name: " ", your_full_name: null, your_display_name: "a_l" })).toEqual({
      status: "ok", classId: "c1", name: "Orgo", term: "", teacher: null, yourFullName: null, yourDisplayName: "a_l",
    });
  });
  it("never reads an unknown or missing answer as being in", () => {
    expect(readPreview(undefined).status).toBe("no_class");
    expect(readPreview({ status: "welcome" }).status).toBe("no_class");
    expect(readMyClass({ class_id: "c", role: "superuser" }).role).toBe("student");
    const page = readClassPage({ class_id: "c", i_teach: "yes" }, []);
    expect([page.iTeach, page.iOwn, page.code]).toEqual([false, false, null]);
  });
  it.each([
    [{ code: "PGRST202", message: "Could not find the function public.my_classes in the schema cache" }, true, "not_ready"],
    [{ code: "42P01" }, true, "not_ready"],
    [{ code: "42703", message: "column p.display_name does not exist" }, true, "not_ready"],
    [{ code: "", message: "TypeError: Failed to fetch" }, true, "offline"],
    [{ code: "PGRST202" }, false, "offline"],
    [{ code: "PGRST303", message: "JWT expired" }, true, "signed_out"],
    [{ code: "42501" }, true, "not_allowed"],
    [{ code: "P0001", message: "class_limit" }, true, "class_limit"],
    [{ code: "XX000", message: "deadlock detected" }, true, "failed"],
    [null, true, "failed"],
  ] as const)("%o online %s is %s", (error, online, why) => {
    expect(whyFrom(error, online)).toBe(why);
  });
  it("says every refusal in plain words", () => {
    for (const line of [...Object.values(JOIN_NOTE), ...Object.values(WHY_NOTE)]) {
      expect(line).toMatch(/^[A-Z].*\.$/);
      expect(line).not.toMatch(/error|null|undefined|PGRST|database|\u2014/i);
    }
  });
});

const member = (userId: string, role: Member["role"], displayName: string | null, more: Partial<Member> = {}): Member => ({
  userId, role, displayName, isOwner: false, fullName: null, avatarUrl: null, ...more,
});

describe("names", () => {
  it("tells the student what the teacher and classmates will each see", () => {
    expect(teacherSees({ yourFullName: "Andrew Liu", yourDisplayName: "a_l" }).name).toBe("Andrew Liu");
    expect(teacherSees({ yourFullName: null, yourDisplayName: "a_l" }).name).toBe("a_l");
    expect(classmatesSee({ yourDisplayName: "a_l" }).name).toBe("a_l");
    // The real name is not an input, so it cannot leak into this line.
    expect(classmatesSee({ yourDisplayName: null }).name).toBe("Classmate");
  });
  it("shows a teacher the real name with the display name under it", () => {
    const seen = member("s", "student", "a_l", { fullName: "Andrew Liu" });
    expect([shownName(seen), secondName(seen)]).toEqual(["Andrew Liu", "a_l"]);
    expect(shownName(member("s", "student", null))).toBe("Classmate");
  });
  it("orders the list teacher, co-teachers, Bloom, TAs, students A to Z", () => {
    const rows = rosterRows({ members: [
      member("1", "student", "zoe"), member("2", "ta", "Marcus"), member("3", "student", "Ben"), member("4", "teacher", "Omar"),
      member("5", "teacher", "Dr Lee", { isOwner: true }), member("6", "student", "adam"),
    ] });
    expect(rows.map((row) => (row.kind === "bloom" ? "Bloom" : shownName(row.member)))).toEqual(["Dr Lee", "Omar", "Bloom", "Marcus", "adam", "Ben", "zoe"]);
  });
});

describe("addresses", () => {
  it("round trips, lights the Feed and has a title", () => {
    expect(parseHash(hrefForClasses())).toEqual({ kind: "classes", view: "list", classId: null });
    expect(parseHash(hrefForClasses("new"))).toEqual({ kind: "classes", view: "new", classId: null });
    expect(parseHash(hrefForClasses("a-b"))).toEqual({ kind: "classes", view: "class", classId: "a-b" });
    expect(barItemOf(parseHash(hrefForClasses("a-b")))).toBe("feed");
    expect(parseHash(hrefForJoin("K7QXM2P"))).toMatchObject({ kind: "tab", tab: "feed" });
    expect(["app/classes", "app/classes/new", "app/classes/a-b"].map(labelForRoute)).toEqual(["Your classes", "Make a class", "Class"]);
  });
});

describe("the migration and the client agree", () => {
  const client = read("src/game/classes/client.ts");
  it("has every function the client calls, with the same argument names", () => {
    const calls = [...client.matchAll(/db\.rpc\("(\w+)"(?:, \{([^}]*)\})?/g)];
    expect(calls.length).toBe(10);
    for (const [, fn, args = ""] of calls) {
      const made = new RegExp(`create function public\\.${fn}\\(([^)]*)\\)`).exec(migration + missedMigration);
      expect(made, fn).not.toBeNull();
      expect([...args.matchAll(/(p_\w+):/g)].map((m) => m[1])).toEqual([...made![1]!.matchAll(/(p_\w+)/g)].map((m) => m[1]));
    }
  });
  it("locks every table and function it makes", () => {
    const tables = [...migration.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
    expect(tables).toEqual(["teacher_roster", "classes", "class_members", "class_join_attempts"]);
    for (const table of tables) {
      expect(migration).toMatch(new RegExp(`alter table public\\.${table}\\s+enable row level security;`));
      expect(migration).toMatch(new RegExp(`revoke all on public\\.${table}\\s+from anon, authenticated;`));
    }
    const made = [...migration.matchAll(/create function public\.(\w+)\([\s\S]*?as \$\$/g)];
    expect(made.length).toBe(14);
    const revokes = [...migration.matchAll(/revoke execute on function[\s\S]*?from public, anon/g)].join(" ");
    for (const [head, fn] of made) {
      expect(head, `${fn} runs as its owner`).toContain("security definer");
      expect(head, `${fn} has a fixed search path`).toContain("set search_path = ''");
      expect(revokes, `${fn} is revoked`).toContain(`public.${fn}(`);
    }
    // The one column that must not be readable.
    expect(/grant select \(([^)]*)\)\s+on public\.classes/.exec(migration)![1]).not.toContain("join_code");
  });
});

describe("made-up classes never ship", () => {
  it("are reached only through a dev-only import, and the build check looks for them", () => {
    const folder = new URL("../classes/", import.meta.url);
    for (const file of readdirSync(folder).filter((f) => /\.tsx?$/.test(f) && f !== "devFake.ts")) {
      const source = readFileSync(new URL(file, folder), "utf8");
      const lines = source.split("\n").filter((line) => line.includes("./devFake"));
      if (file === "client.ts") expect(lines).toHaveLength(1);
      else expect(lines, file).toHaveLength(0);
    }
    expect(read("src/game/classes/client.ts")).toMatch(/if \(import\.meta\.env\.DEV && scene !== null\) \{\s+chosen \?\?= import\("\.\/devFake"\)/);
    const check = read("scripts/check-paywall-preview-absent.mjs");
    expect(check).toContain('"benzene_ben"');
    expect(read("src/game/classes/devFake.ts")).toContain('"benzene_ben"');
  });
});
