import { getSupabase } from "@/lib/supabase";
import { displayNameProblem, displayNameServerError, tidyName } from "@/lib/displayNameRules";

/**
 * The account settings page's talk with the server (owner, 17 Dec 2026).
 *
 * GRACEFUL UNTIL LIVE. The columns, bucket and Edge Function this uses are
 * written but not applied (supabase/migrations/20261217120000_account_settings.sql,
 * supabase/functions/delete-account). Until they are:
 *   - loading falls back to the columns that exist (full_name, institution) and
 *     reports `serverReady: false`, so the page can say what is not saved yet;
 *   - a display name is not lost: with no column it saves nowhere and says so;
 *   - a picture is kept on this device (the site profile store) and says so;
 *   - delete reads a missing function as "not switched on yet" and offers email.
 */

export const PRE_HEALTH_TRACKS = [
  { id: "pre-med", label: "Pre-med" },
  { id: "pre-dental", label: "Pre-dental" },
  { id: "pre-pharmacy", label: "Pre-pharmacy" },
  { id: "pre-pa", label: "Pre-PA" },
  { id: "pre-vet", label: "Pre-vet" },
  { id: "pre-nursing", label: "Pre-nursing" },
  { id: "pre-optometry", label: "Pre-optometry" },
  { id: "other", label: "Another health track" },
  { id: "none", label: "Not pre-health" },
] as const;

export type PreHealthTrack = (typeof PRE_HEALTH_TRACKS)[number]["id"];

export interface AccountFields {
  fullName: string;
  displayName: string;
  institution: string;
  preHealthTrack: PreHealthTrack | "";
  major: string;
  avatarUrl: string | null;
}

export interface AccountLoad {
  fields: AccountFields;
  /** False while the new columns are not applied: only name and school save. */
  serverReady: boolean;
  /** Display-name changes left this month, or null when unknown. */
  changesLeft: number | null;
}

const EMPTY: AccountFields = {
  fullName: "",
  displayName: "",
  institution: "",
  preHealthTrack: "",
  major: "",
  avatarUrl: null,
};

/** Postgres "no such column" and PostgREST "not in the schema cache". */
export function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|schema cache/i.test(error.message ?? "");
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const asTrack = (v: unknown): PreHealthTrack | "" =>
  PRE_HEALTH_TRACKS.some((t) => t.id === v) ? (v as PreHealthTrack) : "";

export async function loadAccount(userId: string): Promise<AccountLoad | { error: string }> {
  const supabase = await getSupabase();
  if (!supabase) return { error: "Sign-in is not set up here." };
  const full = await supabase
    .from("profiles")
    .select("full_name, institution, display_name, avatar_url, pre_health_track, major")
    .eq("id", userId)
    .maybeSingle();
  if (!full.error) {
    const row = (full.data ?? {}) as Record<string, unknown>;
    let changesLeft: number | null = null;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const history = await supabase
      .from("display_name_changes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gt("changed_at", since);
    if (!history.error && typeof history.count === "number") changesLeft = Math.max(0, 3 - history.count);
    return {
      serverReady: true,
      changesLeft,
      fields: {
        fullName: str(row.full_name),
        displayName: str(row.display_name),
        institution: str(row.institution),
        preHealthTrack: asTrack(row.pre_health_track),
        major: str(row.major),
        avatarUrl: str(row.avatar_url) || null,
      },
    };
  }
  if (!isMissingColumn(full.error)) return { error: "Your account did not load. Check your connection and try again." };
  // The migration is not applied: read what exists.
  const basic = await supabase.from("profiles").select("full_name, institution").eq("id", userId).maybeSingle();
  if (basic.error) return { error: "Your account did not load. Check your connection and try again." };
  const row = (basic.data ?? {}) as Record<string, unknown>;
  return {
    serverReady: false,
    changesLeft: null,
    fields: { ...EMPTY, fullName: str(row.full_name), institution: str(row.institution) },
  };
}

/**
 * Save what changed. The display name is checked here first for a quick answer;
 * the server checks it again and its refusal wins.
 */
export async function saveAccount(
  userId: string,
  before: AccountFields,
  next: AccountFields,
  serverReady: boolean,
): Promise<{ error?: string; notSaved?: string[] }> {
  const supabase = await getSupabase();
  if (!supabase) return { error: "Sign-in is not set up here." };

  const patch: Record<string, string | null> = {};
  const notSaved: string[] = [];
  const fullName = tidyName(next.fullName);
  if (fullName !== tidyName(before.fullName)) {
    if (fullName === "") return { error: "Your full name cannot be empty. Your teacher sees it." };
    patch.full_name = fullName.slice(0, 80);
  }
  if (tidyName(next.institution) !== tidyName(before.institution)) patch.institution = tidyName(next.institution).slice(0, 120) || null;

  const display = tidyName(next.displayName);
  const displayChanged = display !== tidyName(before.displayName);
  if (displayChanged && display !== "") {
    const problem = displayNameProblem(display);
    if (problem) return { error: problem };
  }
  const extra: Record<string, string | null> = {};
  if (displayChanged) extra.display_name = display || null;
  if (next.preHealthTrack !== before.preHealthTrack) extra.pre_health_track = next.preHealthTrack || null;
  if (tidyName(next.major) !== tidyName(before.major)) extra.major = tidyName(next.major).slice(0, 80) || null;

  if (serverReady) Object.assign(patch, extra);
  else {
    if ("display_name" in extra) notSaved.push("display name");
    if ("pre_health_track" in extra) notSaved.push("pre-health track");
    if ("major" in extra) notSaved.push("major");
  }
  if (Object.keys(patch).length === 0) return notSaved.length ? { notSaved } : {};

  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select("id");
  if (error) {
    if (String(error.message ?? "").includes("display_name:")) return { error: displayNameServerError(error.message) };
    return { error: "Your changes did not save. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Your account was not found. Sign out, sign back in and try again." };
  return notSaved.length ? { notSaved } : {};
}

/**
 * Shrink a picture to a 256 px square WebP in the browser. A phone photo is
 * several MB; the bucket allows 1 MB and nobody sees an avatar above 96 px.
 */
export async function squareAvatar(file: File, size = 256): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (!blob) throw new Error("encode");
  return blob;
}

/**
 * Upload a profile picture. Returns the public URL on success, or
 * `{ local: dataUrl }` when the bucket is not live yet, so the page can keep it
 * on this device instead.
 */
export async function uploadAvatar(
  userId: string,
  blob: Blob,
): Promise<{ url: string } | { local: string } | { error: string }> {
  const supabase = await getSupabase();
  if (!supabase) return { error: "Sign-in is not set up here." };
  const path = `${userId}/avatar.webp`;
  const up = await supabase.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/webp" });
  if (up.error) {
    const msg = String(up.error.message ?? "");
    if (/bucket not found|not found|row-level security/i.test(msg)) return { local: await blobToDataUrl(blob) };
    return { error: "Your picture did not upload. Check your connection and try again." };
  }
  // A version on the end, so every cache drops the old picture at once.
  const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (error) return isMissingColumn(error) ? { local: await blobToDataUrl(blob) } : { error: "Your picture uploaded but did not attach. Try again." };
  return { url };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/* ------------------------------------------------------------ delete -- */

export type DeleteOutcome =
  | { ok: true }
  | { ok: false; reason: "reauth" | "not-live" | "failed" | "signed-out"; message: string };

/**
 * Ask the server to delete the account. The page has already had the hold, the
 * tap and a fresh sign-in; the function checks the sign-in again itself.
 */
export async function requestAccountDeletion(contactEmail: string): Promise<DeleteOutcome> {
  const supabase = await getSupabase();
  if (!supabase) return { ok: false, reason: "failed", message: "Sign-in is not set up here." };
  const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } });
  if (!error) return { ok: true };
  return deleteFailure(error, contactEmail);
}

/** Exported for a test: how each failure reads. */
export async function deleteFailure(error: unknown, contactEmail: string): Promise<DeleteOutcome & { ok: false }> {
  const ctx = (error as { context?: Response }).context;
  const status = ctx?.status;
  let code = "";
  try {
    const body = ctx ? await ctx.json() : null;
    if (typeof body?.error === "string") code = body.error;
  } catch {
    /* not JSON */
  }
  if (status === 401) return { ok: false, reason: "signed-out", message: "You were signed out. Sign in and try again." };
  if (code === "reauth" || status === 403) {
    return { ok: false, reason: "reauth", message: "For safety, sign in again first. It has to be within the last ten minutes." };
  }
  if (status === undefined && typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, reason: "failed", message: "You are offline. Nothing was removed. Try again when you are back online." };
  }
  // No function at that name yet (404), or the request never reached one: an
  // undeployed function's 404 comes back without CORS headers, so it arrives
  // as a fetch failure with no status at all.
  if (status === 404 || status === undefined) {
    return {
      ok: false,
      reason: "not-live",
      message: `Deleting from here is not switched on yet. Email ${contactEmail} from this address and it will be done by hand within 7 days.`,
    };
  }
  return { ok: false, reason: "failed", message: "Your account was not deleted. Nothing was removed. Try again in a minute." };
}
