/**
 * MADE-UP CLASSES, for tests and for "?classes=<scene>" on a dev server. Never
 * in a build: see devScene() in client.ts.
 *
 * Scenes: student (in no class), enrolled, teacher, new-teacher, no-names, guest, signed-out, offline, not-open,
 * broken, slow.
 *
 * Codes: K7QXM2P works. FFFFFF2 is a class with joining off, GGGGGG2 is full,
 * HHHHHH2 is "too many tries". Anything else is no class.
 */

import type { ClassPageData, ClassroomsClient, Member, MyClass, Result, Why } from "./client";

export const FAKE_CODE = "K7QXM2P";
export const FAKE_ME = "me";

const who = (userId: string, role: Member["role"], fullName: string, displayName: string | null, isOwner = false): Member => ({
  userId, role, isOwner, fullName, displayName, avatarUrl: null,
});
const PEOPLE: readonly Member[] = [
  who("s3", "student", "Priya Raman", "priya.r"),
  who("s1", "student", "Ben Ortiz", "benzene_ben"),
  who("t1", "teacher", "Dana Lee", "Dr Lee", true),
  who("a1", "ta", "Marcus Hill", "marcus h"),
  who("s2", "student", "Zoe Adler", null),
  who("t2", "teacher", "Omar Farouk", "Omar F"),
];

export function fakeClient(scene: string): ClassroomsClient {
  const teaches = scene === "teacher" || scene === "new-teacher";
  const down: Why | null = scene === "offline" ? "offline" : scene === "not-open" ? "not_ready" : scene === "broken" ? "failed" : null;
  const me = scene === "no-names" ? who(FAKE_ME, "student", "", null) : who(FAKE_ME, "student", "Andrew Liu", "andrew_l");

  let mine: MyClass[] = [];
  let pages: ClassPageData[] = [];
  const add = (id: string, name: string, term: string, members: readonly Member[], iTeach: boolean): void => {
    pages.push({ id, name, term, teacher: "Dr Lee", code: FAKE_CODE, joinOn: true, iTeach, iOwn: iTeach, members });
    mine.push({ id, name, term, role: iTeach ? "teacher" : "student", teacher: "Dr Lee" });
  };
  if (scene === "enrolled") add("c1", "Organic Chemistry II", "Spring 2027", [...PEOPLE, me], false);
  if (scene === "teacher") {
    add("c1", "Organic Chemistry II", "Spring 2027", PEOPLE.map((p) => (p.isOwner ? { ...p, userId: FAKE_ME } : p)), true);
    add("c2", "Orgo II honors section with a much longer name than usual", "Spring 2027", [who(FAKE_ME, "teacher", "Dana Lee", "Dr Lee", true)], true);
  }

  // A short wait, so the busy state of each button can be seen.
  const reply = <T,>(value: () => T): Promise<Result<T>> =>
    new Promise((done) => {
      setTimeout(() => done(down === null ? { ok: true, value: value() } : { ok: false, why: down }), scene === "slow" ? 4000 : 60);
    });
  const change = (id: string, next: Partial<ClassPageData>): void => {
    pages = pages.map((page) => (page.id === id ? { ...page, ...next } : page));
  };
  const statusOf = (code: string) =>
    code === "FFFFFF2" ? "join_off" as const
    : code === "GGGGGG2" ? "full" as const
    : code === "HHHHHH2" ? "rate_limited" as const
    : code !== FAKE_CODE ? "no_class" as const
    : mine.some((c) => c.id === "c1") ? "already_member" as const
    : "ok" as const;

  return {
    myClasses: () => reply(() => ({ classes: mine, canCreate: teaches })),
    preview: (code) =>
      reply(() => {
        const status = statusOf(code);
        const found = status === "ok" || status === "already_member";
        return {
          status,
          classId: found ? "c1" : null,
          name: found ? "Organic Chemistry II" : "",
          term: found ? "Spring 2027" : "",
          teacher: found && scene !== "no-names" ? "Dr Lee" : null,
          yourFullName: me.fullName === "" ? null : me.fullName,
          yourDisplayName: me.displayName,
        };
      }),
    join: (code) =>
      reply(() => {
        const status = statusOf(code);
        if (status === "ok") add("c1", "Organic Chemistry II", "Spring 2027", [...PEOPLE, me], false);
        return { status, classId: status === "ok" || status === "already_member" ? "c1" : null };
      }),
    classPage: (id) =>
      reply(() => {
        const page = pages.find((p) => p.id === id);
        if (page === undefined) return null;
        // The server's name rule, so the student's page is checked with what a student gets.
        return page.iTeach ? page : { ...page, code: null, members: page.members.map((m) => ({ ...m, fullName: null })) };
      }),
    createClass: (name, term) =>
      reply(() => {
        const id = `c${pages.length + 5}`;
        add(id, name, term, [who(FAKE_ME, "teacher", "Dana Lee", "Dr Lee", true)], true);
        return id;
      }),
    newCode: (id) => reply(() => (change(id, { code: "R4TVW9B" }), "R4TVW9B")),
    setJoining: (id, on) => reply(() => (change(id, { joinOn: on }), null)),
    leave: (id) => reply(() => ((mine = mine.filter((c) => c.id !== id)), (pages = pages.filter((p) => p.id !== id)), null)),
  };
}
