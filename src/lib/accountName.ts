import { getSupabase } from "@/lib/supabase";
import { displayNameProblem, displayNameServerError, tidyName } from "@/lib/displayNameRules";

/**
 * The student's name, one answer for the site and the game (owner, item 11).
 *
 * There were three stores that never met: the game's local `displayName`, the
 * site's signup form, and the account (`profiles.full_name`, which Google
 * sign-in already fills). A name typed in the game lived in one browser only,
 * so it was missing in the iPad home-screen app, on another device, and after
 * Safari cleared storage. The account is now the one place a name is saved;
 * the local copy is what the game falls back to when nobody is signed in.
 *
 * `profiles_update_own` and the column grant on `full_name`
 * (20260815181500_role_hardening.sql) already let a student update their own
 * name, so this needs no server change.
 */

/**
 * Save the account's private full name (profiles.full_name). Only teachers and
 * staff see it, so the game no longer edits it directly: it is used once, to
 * move a name typed on this device up to an account that has no name at all.
 * Resolves with an error message when it did not save.
 */
export async function saveAccountName(userId: string, name: string): Promise<{ error?: string }> {
  try {
    const supabase = await getSupabase();
    if (!supabase) return { error: "Sign-in is not set up here, so the name cannot be saved." };
    // `.select` returns the rows the update changed. Zero rows is no error to
    // Postgres (a missing profiles row), but nothing reached the account.
    const { data, error } = await supabase.from("profiles").update({ full_name: name }).eq("id", userId).select("id");
    if (error) return { error: "Your name did not save. Check your connection and try again." };
    if (!data || data.length === 0) return { error: "Your account was not found, so your name did not save. Sign out, sign back in and try again." };
    return {};
  } catch {
    return { error: "Your name did not save. Check your connection and try again." };
  }
}

/**
 * Save the name classmates see (profiles.display_name, owner 17 Dec: privacy).
 * The same rule as the account settings page: checked here first for a quick
 * answer, then by the server's trigger, whose refusal wins
 * (supabase/migrations/20261217120000_account_settings.sql).
 * Resolves with an error message when it did not save.
 */
export async function saveDisplayName(userId: string, raw: string): Promise<{ error?: string }> {
  const name = tidyName(raw);
  const problem = displayNameProblem(name);
  if (problem !== null) return { error: problem };
  try {
    const supabase = await getSupabase();
    if (!supabase) return { error: "Sign-in is not set up here, so the name cannot be saved." };
    const { data, error } = await supabase.from("profiles").update({ display_name: name }).eq("id", userId).select("id");
    if (error) {
      const message = String(error.message ?? "");
      if (message.includes("display_name:")) return { error: displayNameServerError(message) };
      // The account-settings migration is not applied yet, so there is no column to save to.
      if (error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|schema cache/i.test(message)) {
        return { error: "Display names are not switched on yet, so your name was not changed." };
      }
      return { error: "Your name did not save. Check your connection and try again." };
    }
    if (!data || data.length === 0) return { error: "Your account was not found, so your name did not save. Sign out, sign back in and try again." };
    return {};
  } catch {
    return { error: "Your name did not save. Check your connection and try again." };
  }
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/**
 * Which name to show. The display name the student chose wins: it is the one
 * that passed the display-name rule and the one classmates see. Without one,
 * only the FIRST word of the private full name is used (the account row, then
 * the sign-in's own metadata), so the surname never shows. Then the name typed
 * on this device.
 */
export function resolveDisplayName(input: {
  readonly displayName?: string | null | undefined;
  readonly profileName: string | null | undefined;
  readonly metaName: string | null | undefined;
  readonly localName: string | null | undefined;
}): string | null {
  return clean(input.displayName) ?? firstNameOf(input.profileName) ?? firstNameOf(input.metaName) ?? clean(input.localName);
}

/** The first word of a name, for a greeting: "Ada Lovelace" says hi to Ada. */
export function firstNameOf(name: string | null | undefined): string | null {
  return clean(name)?.split(/\s+/)[0] ?? null;
}
