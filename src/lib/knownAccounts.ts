import { rememberReturn } from "@/lib/returnTo";

/**
 * Accounts used on this device, for "Switch account" (owner, 17 Dec 2026).
 *
 * WHAT IS KEPT: an email address, the name to show beside it, and when it was
 * last used. Nothing else. No token, no refresh token, no password, no picture
 * URL that could carry a signed query string. Switching is therefore an honest
 * sign out followed by a sign in with the email filled in, the same as Notion's
 * "Add another account" opening its sign-in with the address typed. Holding two
 * live sessions at once would mean keeping a second account's credential in
 * this browser where any script on the page could read it.
 *
 * A shared computer is the case to be careful of, so the list is short (five),
 * each row can be removed, and "Remove from this device" forgets it completely.
 *
 * Pure functions over a storage object, so a test can pass a Map-like fake.
 */

export interface KnownAccount {
  readonly email: string;
  /** What to show above the email. Null when the account had no name yet. */
  readonly name: string | null;
  /** Epoch milliseconds of the last sign-in seen on this device. */
  readonly lastUsed: number;
}

export interface SmallStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KNOWN_ACCOUNTS_KEY = "blueberry.knownAccounts.v1";
/** The email to fill in on the next sign-in card, set by Switch or Add account. */
export const SWITCH_TO_KEY = "blueberry.switchTo.v1";
export const MAX_KNOWN_ACCOUNTS = 5;

/** localStorage, or null when the browser blocks it. */
function local(): SmallStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** sessionStorage: the hand-off to the sign-in card should not outlive the tab. */
function session(): SmallStorage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

const normal = (email: string) => email.trim().toLowerCase();

/** A plausible address. Not validation, only a guard against storing junk. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** The list, newest first. Anything unreadable or malformed is dropped, not thrown. */
export function listKnownAccounts(storage: SmallStorage | null = local()): KnownAccount[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KNOWN_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: KnownAccount[] = [];
    for (const row of parsed) {
      if (typeof row !== "object" || row === null) continue;
      const { email, name, lastUsed } = row as Record<string, unknown>;
      if (typeof email !== "string" || !looksLikeEmail(email)) continue;
      out.push({
        email: normal(email),
        name: typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : null,
        lastUsed: typeof lastUsed === "number" && Number.isFinite(lastUsed) ? lastUsed : 0,
      });
    }
    return out.sort((a, b) => b.lastUsed - a.lastUsed).slice(0, MAX_KNOWN_ACCOUNTS);
  } catch {
    return [];
  }
}

function write(list: readonly KnownAccount[], storage: SmallStorage | null) {
  if (!storage) return;
  try {
    // Only the three fields, whatever the caller passed in.
    const clean = list.map(({ email, name, lastUsed }) => ({ email, name, lastUsed }));
    storage.setItem(KNOWN_ACCOUNTS_KEY, JSON.stringify(clean));
  } catch {
    /* storage full or blocked: the list is a convenience, so nothing breaks */
  }
}

/**
 * Note that this account signed in here. Moves it to the top, keeps the newest
 * name it is given (a null name never wipes a known one), and trims to five.
 */
export function rememberAccount(
  account: { email: string; name?: string | null },
  now: number = Date.now(),
  storage: SmallStorage | null = local(),
): KnownAccount[] {
  if (!looksLikeEmail(account.email)) return listKnownAccounts(storage);
  const email = normal(account.email);
  const existing = listKnownAccounts(storage);
  const before = existing.find((a) => a.email === email);
  const name = account.name?.trim() ? account.name.trim().slice(0, 60) : (before?.name ?? null);
  const next = [{ email, name, lastUsed: now }, ...existing.filter((a) => a.email !== email)].slice(
    0,
    MAX_KNOWN_ACCOUNTS,
  );
  write(next, storage);
  return next;
}

/** Remove one account from this device's list. */
export function forgetAccount(email: string, storage: SmallStorage | null = local()): KnownAccount[] {
  const next = listKnownAccounts(storage).filter((a) => a.email !== normal(email));
  write(next, storage);
  return next;
}

/** Remove every account from this device's list. */
export function forgetAllAccounts(storage: SmallStorage | null = local()): void {
  try {
    storage?.removeItem(KNOWN_ACCOUNTS_KEY);
  } catch {
    /* nothing to do */
  }
}

/**
 * Ask the next sign-in card to open with this email filled in. Empty string
 * means "Add another account": the card opens blank, in sign-in mode.
 */
export function setSwitchTarget(email: string, storage: SmallStorage | null = session()): void {
  try {
    storage?.setItem(SWITCH_TO_KEY, looksLikeEmail(email) ? normal(email) : "");
  } catch {
    /* without the hand-off the card simply opens empty */
  }
}

/**
 * The hand-off, without clearing it. Null when there was none; "" for add
 * account. Safe in a render or a useState initializer, which React may run twice.
 */
export function peekSwitchTarget(storage: SmallStorage | null = session()): string | null {
  try {
    return storage?.getItem(SWITCH_TO_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Clear the hand-off, once the sign-in page has it, so a reload opens the card empty. */
export function clearSwitchTarget(storage: SmallStorage | null = session()): void {
  try {
    storage?.removeItem(SWITCH_TO_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Read and clear in one go, for callers outside React. */
export function takeSwitchTarget(storage: SmallStorage | null = session()): string | null {
  const value = peekSwitchTarget(storage);
  if (value !== null) clearSwitchTarget(storage);
  return value;
}

/**
 * Sign out, then open the glass card with `email` filled in ("" for a blank card).
 * After the sign-in, the visitor comes back to where they were (returnTo.ts).
 */
export function switchToAccount(email: string, signOut: () => void): void {
  setSwitchTarget(email);
  rememberReturn(window.location.hash);
  signOut();
  window.location.hash = "#/signin";
}

/** Initials for an account's round badge: "Ada Lovelace" is AL, an email its first letter. */
export function accountInitials(account: { email: string; name: string | null }): string {
  const words = account.name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  if (words.length === 1) return words[0][0].toUpperCase();
  return (account.email[0] ?? "?").toUpperCase();
}
