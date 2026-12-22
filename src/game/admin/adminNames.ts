/**
 * How the admin pages name a learner (owner, 17 Dec 2026: privacy).
 *
 * By default every admin list shows a first name and a last initial, "Andrew L.",
 * and never an email. The owner, and only the owner, can switch the lists to show
 * each learner's display name instead (the name classmates see).
 *
 * Who counts as the owner is the role the server stores on the signed-in account's
 * profiles row (`profiles.role`, read by lib/AuthContext.tsx, the same row the SQL
 * function is_staff() reads). It is never a flag the browser sets for itself: the
 * switch below is saved in the browser, but it only has an effect when that server
 * role says "owner". An admin who sets the saved value by hand still sees "Andrew L.".
 *
 * Where you see it: the Activity page's table and account picker, and the admin
 * side panel over the app (AdminPanel.tsx).
 * Stored in: localStorage "bb-admin-names" ("short" or "display"), this browser only.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { AccountRole } from "@/lib/account";

/** "short" is "Andrew L."; "display" is the learner's chosen display name. */
export type NameMode = "short" | "display";

/** The profile fields a name can be built from. Every one may be missing. */
export interface NameSource {
  readonly id: string;
  readonly full_name?: string | null;
  readonly display_name?: string | null;
  readonly email?: string | null;
}

const KEY = "bb-admin-names";
const EVENT = "bb-admin-names-change";

// First letter up, the rest as typed: "andrew" -> "Andrew", "McKay" stays "McKay".
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * "Andrew Liu" -> "Andrew L.", "Andrew" -> "Andrew". With no name, the part of the
 * email before the @ is read the same way ("andrew.liu@..." -> "Andrew L."), so the
 * address itself is never shown. With neither, "Learner" and the first four
 * characters of the account id, so two unnamed learners can still be told apart.
 */
export function shortName(source: NameSource): string {
  const full = source.full_name?.trim() ?? "";
  const fromEmail = (source.email ?? "").split("@")[0]?.trim() ?? "";
  const words = (full !== "" ? full.split(/\s+/) : fromEmail.split(/[._\-+\s]+/)).filter((w) => /\p{L}/u.test(w));
  if (words.length === 0) return `Learner ${source.id.slice(0, 4)}`;
  const first = capital(words[0]!);
  if (words.length === 1) return first;
  const last = words[words.length - 1]!;
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}

/** The name an admin list shows for one learner, in the given mode. */
export function adminName(source: NameSource, mode: NameMode): string {
  if (mode === "display") {
    const shown = source.display_name?.trim();
    if (shown) return shown;
  }
  return shortName(source);
}

/** The mode that actually applies: the saved choice for the owner, "short" for everyone else. */
export function effectiveNameMode(role: AccountRole, saved: NameMode): NameMode {
  return role === "owner" ? saved : "short";
}

function readSaved(): NameMode {
  try {
    return window.localStorage.getItem(KEY) === "display" ? "display" : "short";
  } catch {
    return "short";
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Save the owner's choice and tell every open list to redraw. */
export function saveNameMode(mode: NameMode): void {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    /* a private window: the choice lasts until the page closes */
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * The mode for the signed-in account, and a setter that only the owner can use.
 * `canChoose` is true only when the server role is "owner".
 */
export function useNameMode(role: AccountRole): { mode: NameMode; canChoose: boolean; setMode: (mode: NameMode) => void } {
  const saved = useSyncExternalStore(subscribe, readSaved, () => "short" as NameMode);
  const canChoose = role === "owner";
  const setMode = useCallback(
    (mode: NameMode) => {
      if (canChoose) saveNameMode(mode);
    },
    [canChoose],
  );
  return { mode: effectiveNameMode(role, saved), canChoose, setMode };
}
