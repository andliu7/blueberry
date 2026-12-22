/**
 * Delete my account (owner, 17 Dec 2026).
 *
 * WRITTEN, NOT DEPLOYED. Until it is, the account page says deleting is not
 * switched on yet and gives the contact address (src/lib/accountSettings.ts
 * reads the 404 as that).
 *
 * The page asks for three things before it calls this: a 3 second hold, a tap on
 * the trash can, and signing in again. The last one is the one this function
 * checks, because the other two happen in the browser and a script can skip
 * them. A stolen session token alone cannot delete an account: the caller must
 * have signed in (password, emailed code or Google) within the last ten minutes.
 *
 * What happens, in order:
 *   1. who is calling, from their own token (never from the request body)
 *   2. they signed in within RECENT_MS, or 403 "reauth"
 *   3. the body says confirm: "DELETE", so a stray call does nothing
 *   4. any live Stripe subscription is cancelled now, so nobody is billed for
 *      an account that no longer exists (no refund is issued automatically;
 *      the page says so)
 *   5. their files in the avatars bucket are removed
 *   6. the auth user is deleted. Every user table references auth.users with
 *      on delete cascade or set null, so profile, progress, cards, settings and
 *      display-name history go with it; staff-authored lesson rows keep their
 *      content with the author set to null.
 *
 * verify_jwt stays at the default (on), so the gateway rejects a missing token
 * before this code runs.
 */

import { CORS, json, serviceClient, stripe, userClient } from "../_shared/billing.ts";

/** How recent a sign-in must be to delete. */
const RECENT_MS = 10 * 60 * 1000;

/** Stripe statuses that can still charge. */
const LIVE = new Set(["active", "trialing", "past_due", "unpaid", "incomplete"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  // 1. Who, from the token.
  const supabase = userClient(req.headers.get("Authorization") ?? "");
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return json({ ok: false, error: "not-signed-in" }, 401);

  // 2. A fresh sign-in.
  const lastSignIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
  if (!Number.isFinite(lastSignIn) || Date.now() - lastSignIn > RECENT_MS) {
    return json({ ok: false, error: "reauth" }, 403);
  }

  // 3. An explicit confirmation.
  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body: falls through to the check below */
  }
  if (body.confirm !== "DELETE") return json({ ok: false, error: "confirm" }, 400);

  const admin = serviceClient();

  // 4. Stop billing. A failure here stops the deletion: deleting first would
  // leave a subscription charging a person we can no longer find.
  if (Deno.env.get("STRIPE_SECRET_KEY")) {
    const { data: subs, error } = await admin
      .from("entitlements")
      .select("stripe_subscription_id, status")
      .eq("user_id", user.id);
    if (error) return json({ ok: false, error: "billing-read" }, 500);
    for (const row of subs ?? []) {
      if (!row.stripe_subscription_id || !LIVE.has(String(row.status))) continue;
      try {
        await stripe.subscriptions.cancel(row.stripe_subscription_id);
      } catch (e) {
        // Already cancelled on Stripe's side is fine; anything else stops here.
        const code = (e as { code?: string }).code;
        if (code !== "resource_missing") return json({ ok: false, error: "billing-cancel" }, 502);
      }
    }
  }

  // 5. Their pictures. Best effort: an orphaned avatar is a few KB under a
  // random id, not a reason to refuse the deletion they asked for.
  try {
    const { data: files } = await admin.storage.from("avatars").list(user.id, { limit: 100 });
    if (files && files.length > 0) {
      await admin.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));
    }
  } catch {
    /* bucket not created yet, or already empty */
  }

  // 6. The account itself.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json({ ok: false, error: "delete-failed" }, 500);

  return json({ ok: true });
});
