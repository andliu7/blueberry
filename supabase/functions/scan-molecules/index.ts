/**
 * The Sandbox scan's photo reader: a picture in, SMILES out.
 *
 * NOT DEPLOYED. This file is ready and has never run against the live API or
 * the live database. The request to the model was checked field by field
 * against the SDK's documentation on 22 Dec 2026 (model id, image block,
 * output_config.effort and output_config.format, the fallback beta and its
 * "default" form, stop_reason). That is a reading, not a run: step 5 of the
 * owner's steps is the first real call. The owner's steps to turn it on are in
 * documentation/designs/sandbox-scan.md ("Owner's steps").
 *
 * What it does, in order:
 *   1. Signed in? The caller's own token is checked by Supabase. A guest gets
 *      "not-signed-in" and the page offers the sign-in.
 *   2. Allowed right now? A teacher's exam switch: a row in scan_pause whose
 *      window holds now stops the reader for every student (isPaused below).
 *   3. A scan left? `scan_spend` takes one from the student's balance inside
 *      one database transaction, so two requests at once cannot both spend the
 *      last scan. The browser cannot call it and cannot write the tables.
 *   4. Read the picture with a vision model. The picture is held in memory
 *      for this one request. It is never written to storage, a table or a log.
 *   5. Nothing readable, or the model failed? That very scan is given back
 *      (`scan_refund`, by the id `scan_spend` returned): only a scan that
 *      returned molecules is counted. Five given back in 24 hours and
 *      `scan_spend` refuses until tomorrow, so blank pictures are not free.
 *
 * What it does NOT do: decide chemistry. It returns what is drawn. The browser
 * runs every SMILES through RDKit before drawing it, the student confirms or
 * fixes each one, and the reaction comes from the catalogue's rules, not from
 * this model.
 *
 * Secrets: ANTHROPIC_API_KEY and SUPABASE_SERVICE_ROLE_KEY, both server side
 * only. Nothing here reads a VITE_ variable.
 */
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";
/** Room for the model's own thinking plus a short JSON answer. */
const MAX_TOKENS = 8000;
/** About 5MB of picture once decoded. The page scales a photo to 1568px first, so a real one is far under this. */
const MAX_BASE64 = 7_000_000;
const MEDIA = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
/** The entitlement statuses that count as Pro, the same set as `isPro` in src/lib/billing.ts. */
const USABLE = ["active", "trialing", "past_due", "complete"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = [
  "You read hand-drawn or printed organic chemistry structures from a photo for a study app.",
  "Return every separate molecule or ion that is drawn or named as a starting material or reagent, each as one SMILES string.",
  "If the picture shows a reaction arrow, return only what is before the arrow or written over it. Never return a product, and never work out a product yourself.",
  "Write exactly what is drawn. Do not correct the chemistry, complete a partial structure, or add anything that is not on the page.",
  "Write a salt as its reacting ion (NaCN as [C-]#N, NaOH as [OH-]). Leave out solvents and catalysts that are only named in words.",
  "Include wedge and dash stereo in the SMILES only when it is drawn.",
  "If you cannot tell what an atom, bond or charge is, give your best reading and set unsure to true for that molecule.",
  "If there is no chemical structure in the picture, return an empty list.",
].join(" ");

const FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      molecules: {
        type: "array",
        items: {
          type: "object",
          properties: { smiles: { type: "string" }, unsure: { type: "boolean" } },
          required: ["smiles", "unsure"],
          additionalProperties: false,
        },
      },
    },
    required: ["molecules"],
    additionalProperties: false,
  },
} as const;

interface Read {
  readonly smiles: string;
  readonly unsure: boolean;
}

/** The model's reading, or null when it failed, refused or answered in another shape. */
async function readPicture(apiKey: string, data: string, mediaType: string): Promise<Read[] | null> {
  const client = new Anthropic({ apiKey });
  try {
    // If the model declines the request, `fallbacks: "default"` lets the API retry it on another model inside the same call.
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: FORMAT },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data } },
            { type: "text", text: "Read the molecules in this picture." },
          ],
        },
      ],
      // deno-lint-ignore no-explicit-any
    } as any);
    if (response.stop_reason !== "end_turn") {
      console.error("scan-molecules: stopped with", response.stop_reason);
      return null;
    }
    // deno-lint-ignore no-explicit-any
    const text = (response.content as any[]).find((block) => block.type === "text")?.text;
    if (typeof text !== "string") return null;
    const parsed = JSON.parse(text) as { molecules?: unknown };
    if (!Array.isArray(parsed.molecules)) return null;
    const out: Read[] = [];
    for (const m of parsed.molecules.slice(0, 8)) {
      if (typeof m?.smiles === "string" && m.smiles.trim() !== "" && m.smiles.length <= 300) out.push({ smiles: m.smiles.trim(), unsure: m.unsure === true });
    }
    return out;
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) console.error("scan-molecules: rate limited");
    else if (error instanceof Anthropic.APIError) console.error("scan-molecules: API error", error.status, error.message);
    else console.error("scan-molecules: failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

/**
 * Has a teacher turned scanning off right now (an exam)?
 *
 * A row in scan_pause whose window holds now. Today a pause covers every
 * student (class_id is null), because classes are not tables yet; when
 * Classrooms lands, this query also matches the caller's classes. Staff are
 * not paused: `asCaller` asks is_staff() with the caller's own token.
 * If the table cannot be read the answer is "paused": an exam switch that
 * fails open is not a switch.
 */
async function isPaused(admin: SupabaseClient, asCaller: SupabaseClient): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await admin.from("scan_pause").select("id").is("class_id", null).lte("starts_at", now).gt("ends_at", now).limit(1);
  if (error) {
    console.error("scan-molecules: scan_pause read failed", error.message);
    return true;
  }
  if ((data ?? []).length === 0) return false;
  const { data: staff } = await asCaller.rpc("is_staff");
  return staff !== true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!apiKey || !url || !anon || !service) return json({ ok: false, error: "not-configured" }, 500);

  // Who is asking: the caller's own token, checked by Supabase. Never a user id from the request body.
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: who, error: authError } = await asCaller.auth.getUser();
  if (authError || !who.user) return json({ ok: false, error: "not-signed-in" }, 401);
  const userId = who.user.id;

  let image = "";
  let mediaType = "";
  try {
    const body = await req.json();
    image = typeof body?.image === "string" ? body.image : "";
    mediaType = typeof body?.media_type === "string" ? body.media_type : "";
  } catch {
    return json({ ok: false, error: "malformed" }, 400);
  }
  if (image === "" || !MEDIA.has(mediaType)) return json({ ok: false, error: "malformed" }, 400);
  if (image.length > MAX_BASE64) return json({ ok: false, error: "too-large" }, 413);

  // The service key, for the two things a student must not be able to do: read entitlements for the quota decision and spend a scan.
  const admin = createClient(url, service, { auth: { persistSession: false } });

  if (await isPaused(admin, asCaller)) return json({ ok: false, error: "blocked" }, 403);

  const { data: paid } = await admin.from("entitlements").select("status, access_until").eq("user_id", userId).in("status", USABLE);
  const pro = (paid ?? []).some((e) => e.access_until === null || new Date(e.access_until) > new Date());

  const { data: spent, error: spendError } = await admin.rpc("scan_spend", { p_user: userId, p_pro: pro });
  const row = Array.isArray(spent) ? spent[0] : spent;
  if (spendError || !row) {
    console.error("scan-molecules: scan_spend failed", spendError?.message);
    return json({ ok: false, error: "failed" }, 500);
  }
  // "misses": too many pictures today with nothing readable in them. "quota": the scans are used up.
  if (row.ok !== true) return json({ ok: false, error: row.reason === "misses" ? "misses" : "quota", next: row.next_refill ?? null }, 429);

  const molecules = await readPicture(apiKey, image, mediaType);
  // The picture is not used again after this line and was never stored.

  if (molecules === null || molecules.length === 0) {
    // Not counted: give the scan back and say what the student has now.
    const { data: back } = await admin.rpc("scan_refund", { p_user: userId, p_usage: row.usage_id, p_outcome: molecules === null ? "failed" : "nothing" });
    const left = pro ? null : typeof back === "number" ? back : row.balance_left + 1;
    if (molecules === null) return json({ ok: false, error: "failed", left }, 502);
    return json({ ok: true, molecules: [], left });
  }

  return json({ ok: true, molecules, left: pro ? null : row.balance_left });
});
