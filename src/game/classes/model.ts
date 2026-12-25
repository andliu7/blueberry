/**
 * The rules and the words of joining a class, with no React and no network.
 */

import { GAME_HREF, hashParam, hrefForJoin, JOIN_PARAM } from "../app/routes";
import type { ClassPageData, JoinPreview, JoinStatus, Member, Why } from "./client";

/* --------------------------------------------------------------- codes --- */

export const CODE_LENGTH = 7;
/** The letters and numbers a code can hold. No 0 or O, no 1, I or L. The migration has the same list. */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

const isCodeChar = (char: string): boolean => CODE_ALPHABET.includes(char);

/**
 * Whatever a student typed or pasted, as up to 7 capital letters and numbers.
 * Takes a whole invite link, and takes "Join us with K7QXM2P" too.
 */
export function cleanCode(raw: string): string {
  const linked = /[?&]join=([^&#\s]*)/i.exec(raw);
  const upper = (linked?.[1] ?? raw).toUpperCase();
  const plain = upper.replace(/[^A-Z0-9]/g, "");
  if (plain.length > CODE_LENGTH) {
    const word = upper.split(/[^A-Z0-9]+/).find((part) => part.length === CODE_LENGTH && [...part].every(isCodeChar));
    if (word !== undefined) return word;
  }
  return plain.slice(0, CODE_LENGTH);
}

/** A character no code has, or null. Caught here so a misread O does not use up one of the ten tries. */
export function badCodeChar(code: string): string | null {
  return [...code].find((char) => !isCodeChar(char)) ?? null;
}

export const isWholeCode = (code: string): boolean => code.length === CODE_LENGTH && badCodeChar(code) === null;

/** The code an open invite link carries, or null. An empty one still opens the sheet. */
export function codeInLink(): string | null {
  const raw = hashParam(JOIN_PARAM);
  return raw === null ? null : cleanCode(raw);
}

/** The whole address a teacher copies. */
export function inviteLink(code: string, page = `${window.location.origin}${window.location.pathname}`): string {
  return `${page}${hrefForJoin(code)}`;
}

/** Take "?join=" out of the address without a navigation, so a reload does not reopen the sheet. */
export function dropCodeFromLink(): void {
  const { pathname, search, hash } = window.location;
  if (!hash.startsWith(GAME_HREF) || !hash.includes(`${JOIN_PARAM}=`)) return;
  window.history.replaceState(window.history.state, "", `${pathname}${search}${hash.split("?")[0]}`);
}

/* --------------------------------------------------------------- names --- */

/** What the teacher will read beside your work. The server's rule, said before you join. */
export function teacherSees(preview: Pick<JoinPreview, "yourFullName" | "yourDisplayName">): { readonly name: string; readonly note: string } {
  if (preview.yourFullName !== null) return { name: preview.yourFullName, note: "Your real name" };
  if (preview.yourDisplayName !== null) return { name: preview.yourDisplayName, note: "You have not added your real name yet" };
  return { name: "No name yet", note: "Add your name so they know who you are" };
}

/** What everyone else in the class will read. Never the real name. */
export function classmatesSee(preview: Pick<JoinPreview, "yourDisplayName">): { readonly name: string; readonly note: string } {
  if (preview.yourDisplayName !== null) return { name: preview.yourDisplayName, note: "Your display name and picture" };
  return { name: "Classmate", note: "Pick a display name to change this" };
}

/** The name on a member's row, for whoever is looking. */
export function shownName(member: Member): string {
  return member.fullName ?? member.displayName ?? (member.role === "student" ? "Classmate" : "Teacher");
}

/** A teacher also sees the display name when it differs, to match a face in the app to a student. */
export function secondName(member: Member): string | null {
  return member.fullName !== null && member.displayName !== null && member.displayName !== member.fullName ? member.displayName : null;
}

/** "Taught by Dr Lee", or nothing to say when the teacher has not picked a name. */
export const taughtBy = (teacher: string | null): string => (teacher === null ? "Your teacher has not added a name yet" : `Taught by ${teacher}`);

/* ------------------------------------------------------- the class list -- */

export type RosterRow = { readonly kind: "bloom" } | { readonly kind: "member"; readonly member: Member; readonly label: string };

/**
 * The owner's order (24 Dec): teacher, co-teachers, Bloom, TAs, then students
 * A to Z by the name on the row.
 */
export function rosterRows(page: Pick<ClassPageData, "members">): readonly RosterRow[] {
  const byName = (a: Member, b: Member): number => shownName(a).localeCompare(shownName(b), "en", { sensitivity: "base" });
  const pick = (test: (member: Member) => boolean, label: string): RosterRow[] =>
    page.members.filter(test).sort(byName).map((member) => ({ kind: "member" as const, member, label }));
  return [
    ...pick((m) => m.isOwner, "Teacher"),
    ...pick((m) => !m.isOwner && m.role === "teacher", "Co-teacher"),
    { kind: "bloom" as const },
    ...pick((m) => !m.isOwner && m.role === "ta", "TA"),
    ...pick((m) => !m.isOwner && m.role === "student", ""),
  ];
}

/* --------------------------------------------------------------- words --- */

/** Why a code did not work. The first two statuses are not problems, so they have no line. */
export const JOIN_NOTE: Readonly<Record<Exclude<JoinStatus, "ok" | "already_member">, string>> = {
  no_class: "No class has that code. Check it with your teacher and try again.",
  join_off: "This class is not taking new students right now. Ask your teacher to turn joining on.",
  full: "This class is full. Ask your teacher.",
  rate_limited: "That is a lot of tries. Check the code with your teacher and try again in an hour.",
};

export const NOT_OPEN = "Classrooms are not open yet.";

export const WHY_NOTE: Readonly<Record<Why, string>> = {
  not_ready: NOT_OPEN,
  offline: "You are offline. Get back online and try again.",
  signed_out: "You were signed out. Sign in and try again.",
  not_allowed: "Your account cannot do that.",
  class_limit: "You already have 20 classes, the most one account can run.",
  failed: "That did not work, and it is on us. Try again in a minute.",
};

export function badCharNote(char: string): string {
  return `Codes never have ${"01".includes(char) ? `the number ${char}` : `the letter ${char}`}. Look at that one again.`;
}
