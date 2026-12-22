/**
 * What a display name may be (owner, 17 Dec 2026).
 *
 * Classmates see each other's display name, never the real full name, so this is
 * the name that other students read. The server is the rule: the migration
 * 20261217120000_account_settings.sql runs the same checks in a trigger, adds the
 * one this file cannot (a name that copies a staff member's), and counts the
 * three changes a month. This copy only answers early, so a student is told why
 * while they type instead of after a round trip. If the two ever disagree, the
 * server wins and its reason is shown.
 *
 * Matching is done on a folded form: lower case, accents removed, common digit
 * and symbol swaps undone (0 to o, 1 to i, 3 to e, 4 to a, 5 to s, 7 to t, @ to a,
 * $ to s), and everything that is not a letter dropped. So "Bl00-Berry" and
 * "a d m i n" fold to words the list catches.
 */

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;
/** Changes allowed in any rolling 30 days. Enforced by the server. */
export const DISPLAY_NAME_CHANGES_PER_MONTH = 3;

/**
 * Names that would read as Blueberry speaking, or as someone with authority.
 * The first list is matched anywhere in the folded name, so "Blueberry Team" and
 * "xAdminx" are both caught. The second only as a whole word, because each sits
 * inside ordinary names (Stafford, Bloomfield, Modesto).
 */
export const RESERVED_ANYWHERE = ["blueberry", "admin", "moderator", "official", "helpdesk"] as const;
export const RESERVED_WHOLE_WORD = ["bloom", "staff", "owner", "system", "support", "mod", "mods", "instructor", "professor", "teacher", "ta"] as const;

/**
 * A short starter list of vulgar words. The server's table
 * (`display_name_blocked_terms`) is the list that counts, and the owner extends it
 * there without a deploy; slurs live only in that table, not in the shipped page.
 *
 * Two kinds, because a word hidden inside an ordinary name is the classic false
 * alarm (Hancock, Essex, Dickens, Nazir): the first list is matched anywhere in
 * the folded name, the second only as a whole word.
 */
export const VULGAR_ANYWHERE = ["fuck", "bitch", "whore", "slut", "porn", "hitler", "asshole", "pussy"] as const;
export const VULGAR_WHOLE_WORD = ["shit", "cunt", "dick", "cock", "sex", "penis", "vagina", "bastard", "nazi"] as const;

const SWAPS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

/** The folded form names are compared in. */
export function foldName(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => SWAPS[c] ?? c)
    .replace(/[^a-z]/g, "");
}

/** Spaces squeezed and trimmed: what is saved. */
export function tidyName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Why a display name cannot be used, in a sentence for the student, or null when
 * it can. Pure, so a test pins each rule.
 */
export function displayNameProblem(raw: string): string | null {
  const name = tidyName(raw);
  if (name.length < DISPLAY_NAME_MIN) return `Use at least ${DISPLAY_NAME_MIN} characters.`;
  if (name.length > DISPLAY_NAME_MAX) return `Keep it to ${DISPLAY_NAME_MAX} characters.`;
  // Letters from any script, digits, spaces and a few joiners. No emoji or
  // invisible characters, which are how names get made to look like other names.
  if (!/^[\p{L}\p{M}\p{N} .'_-]+$/u.test(name)) return "Use letters, numbers, spaces, and . ' _ - only.";
  if (!/\p{L}/u.test(name)) return "Include at least one letter.";
  // A "1" stands in for i and for l about equally ("B1ueberry", "D1ck"), so the
  // name is folded both ways and either reading can match.
  const folds = [foldName(name), foldName(name.replace(/1/g, "l"))];
  const pieces = name.split(/[\s._'-]+/);
  const words = [...pieces.map(foldName), ...pieces.map((p) => foldName(p.replace(/1/g, "l")))];
  const hits = (anywhere: readonly string[], whole: readonly string[]) =>
    anywhere.some((part) => folds.some((f) => f.includes(part))) || whole.some((word) => words.includes(word));
  if (hits(RESERVED_ANYWHERE, RESERVED_WHOLE_WORD)) {
    return "That name is kept for Blueberry and course staff. Pick another.";
  }
  if (hits(VULGAR_ANYWHERE, VULGAR_WHOLE_WORD)) {
    return "Pick a name classmates can see.";
  }
  return null;
}

/**
 * Turns the server's refusal into the student's sentence. The trigger raises
 * messages that start with "display_name:" (see the migration); anything else is
 * a connection or permission problem.
 */
export function displayNameServerError(message: string | null | undefined): string {
  const m = message ?? "";
  if (m.includes("display_name: limit")) {
    return `You can change your display name ${DISPLAY_NAME_CHANGES_PER_MONTH} times a month. Try again later.`;
  }
  if (m.includes("display_name: reserved")) return "That name is kept for Blueberry and course staff. Pick another.";
  if (m.includes("display_name: impersonation")) return "That name matches a member of staff. Pick another.";
  if (m.includes("display_name: blocked")) return "Pick a name classmates can see.";
  if (m.includes("display_name: format")) return "Use 2 to 24 letters, numbers, spaces, and . ' _ - only.";
  return "Your display name did not save. Check your connection and try again.";
}
