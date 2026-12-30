import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { useAuth } from "@/lib/AuthContext";
import { useSession } from "@/lib/useSession";
import { profileStore, useProfile } from "@/lib/profile";
import { rememberReturn } from "@/lib/returnTo";
import { forgetAccount, accountInitials } from "@/lib/knownAccounts";
import { DISPLAY_NAME_CHANGES_PER_MONTH, DISPLAY_NAME_MAX, displayNameProblem } from "@/lib/displayNameRules";
import {
  PRE_HEALTH_TRACKS,
  loadAccount,
  requestAccountDeletion,
  saveAccount,
  squareAvatar,
  uploadAvatar,
  type AccountFields,
} from "@/lib/accountSettings";
import { sendEmailCode, signInWithEmail, verifyEmailCode } from "@/lib/useSupabaseSession";
import { EMAIL } from "@/data/site";
import "./account.css";

/**
 * Account settings (owner, 17 Dec 2026). One component, two homes: the site's
 * #/d/account and the game's #/app/me/account.
 *
 * The bar is Duolingo's Profile settings: picture on top, labelled grey fields,
 * email shown, one red DELETE ACCOUNT at the foot. Where this goes further:
 *   - it says who sees what: classmates see the display name, only teachers of
 *     your own class see the full name;
 *   - a display name is checked while typed, with the reason in a sentence, and
 *     the page says how many of the month's three changes are left;
 *   - deleting needs a 3 second hold, then a tap on the trash can, then signing
 *     in again, and only then calls the server (which checks the sign-in again).
 *     Duolingo's 4 second countdown makes you wait; a hold makes you mean it.
 *
 * Until the migration is applied, fields the server cannot hold yet say so
 * instead of pretending to save (lib/accountSettings.ts).
 */

const EMPTY: AccountFields = { fullName: "", displayName: "", institution: "", preHealthTrack: "", major: "", avatarUrl: null };

export function AccountSettings({ backHref }: { backHref?: string }) {
  const { user, loading } = useAuth();
  const session = useSession();

  if (loading) return <p className="bb-loading acct-quiet">Loading your account…</p>;
  if (!user || !session) {
    return (
      <div className="acct">
        <section className="acct-card">
          <h2 className="acct-h2">Sign in to manage your account</h2>
          <p className="acct-quiet">Your name, picture and school live on your account.</p>
          <div className="acct-actions" style={{ marginTop: "0.9rem" }}>
            <a href="#/signin" className="acct-btn" onClick={() => rememberReturn(window.location.hash)}>
              Sign in
            </a>
            {backHref ? (
              <a href={backHref} className="acct-btn acct-btn--ghost">
                Back
              </a>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];
  return (
    <AccountForm
      key={user.id}
      userId={user.id}
      email={user.email ?? session.email}
      fallbackPicture={session.picture}
      hasPassword={providers.includes("email")}
      provider={providers.includes("google") ? "Google" : "email"}
      signOut={session.signOut}
    />
  );
}

function AccountForm({
  userId,
  email,
  fallbackPicture,
  hasPassword,
  provider,
  signOut,
}: {
  userId: string;
  email: string;
  fallbackPicture: string | null;
  hasPassword: boolean;
  provider: string;
  signOut: () => void;
}) {
  const { refreshRole } = useAuth();
  const local = useProfile();
  const [before, setBefore] = useState<AccountFields>(EMPTY);
  const [draft, setDraft] = useState<AccountFields>(EMPTY);
  const [serverReady, setServerReady] = useState(true);
  const [changesLeft, setChangesLeft] = useState<number | null>(null);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "saving" | "failed">("loading");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { display: useId(), full: useId(), email: useId(), school: useId(), track: useId(), major: useId() };

  useEffect(() => {
    let live = true;
    void loadAccount(userId).then((result) => {
      if (!live) return;
      if ("error" in result) {
        setState("failed");
        setStatus({ text: result.error, error: true });
        return;
      }
      setBefore(result.fields);
      setDraft(result.fields);
      setServerReady(result.serverReady);
      setChangesLeft(result.changesLeft);
      setState("ready");
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const picture = draft.avatarUrl ?? local.avatar ?? fallbackPicture;
  const displayProblem =
    draft.displayName.trim() !== "" && draft.displayName.trim() !== before.displayName.trim()
      ? displayNameProblem(draft.displayName)
      : null;
  const dirty = (Object.keys(EMPTY) as (keyof AccountFields)[]).some((k) => k !== "avatarUrl" && draft[k] !== before[k]);
  const set = (key: keyof AccountFields) => (value: string) => {
    setStatus(null);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  async function save() {
    if (displayProblem) return;
    setState("saving");
    const result = await saveAccount(userId, before, draft, serverReady);
    setState("ready");
    if (result.error) {
      setStatus({ text: result.error, error: true });
      return;
    }
    const displayChanged = draft.displayName.trim() !== before.displayName.trim() && serverReady;
    setBefore(draft);
    // Re-read the profile row, so the game's Me page shows the new display name at once.
    refreshRole();
    if (displayChanged && changesLeft !== null && draft.displayName.trim() !== "") setChangesLeft(Math.max(0, changesLeft - 1));
    setStatus({
      text: result.notSaved?.length
        ? `Saved. Your ${result.notSaved.join(", ")} will save once account settings are switched on.`
        : "Saved.",
      error: false,
    });
  }

  async function pickPicture(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setStatus(null);
    try {
      const blob = await squareAvatar(file);
      const result = await uploadAvatar(userId, blob);
      if ("url" in result) {
        setDraft((d) => ({ ...d, avatarUrl: result.url }));
        setBefore((b) => ({ ...b, avatarUrl: result.url }));
        setStatus({ text: "Picture updated.", error: false });
      } else if ("local" in result) {
        profileStore.save({ ...profileStore.get(), avatar: result.local });
        setStatus({ text: "Picture saved on this device. It moves to your account once pictures are switched on.", error: false });
      } else setStatus({ text: result.error, error: true });
    } catch {
      setStatus({ text: "That file is not a picture we can read. Try a JPG or PNG.", error: true });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const shownName = draft.displayName.trim() || draft.fullName.trim() || email;
  const missingPath = draft.preHealthTrack === "" || draft.major.trim() === "";

  return (
    <div className="acct" data-account-settings>
      <section className="acct-card acct-face" aria-label="Profile picture">
        <span className="acct-avatar">
          {picture ? (
            <img src={picture} alt="" referrerPolicy="no-referrer" />
          ) : (
            accountInitials({ email, name: draft.fullName || null })
          )}
        </span>
        <div className="acct-face-text">
          <p className="acct-face-name">{shownName}</p>
          <button
            type="button"
            className="acct-link"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || state === "loading"}
          >
            {uploading ? "Uploading…" : picture ? "Change picture" : "Add a picture"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="acct-sr"
            tabIndex={-1}
            aria-label="Choose a profile picture"
            onChange={(e) => void pickPicture(e.target.files?.[0])}
          />
        </div>
      </section>

      <section className="acct-card" aria-labelledby="acct-details-title">
        <h2 id="acct-details-title" className="acct-h2">
          Your details
        </h2>
        <form
          className="acct-form"
          aria-busy={state !== "ready"}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field id={ids.display} label="Display name" hint={
            displayProblem ?? (
              serverReady
                ? `Classmates see this.${changesLeft !== null ? ` ${changesLeft} of ${DISPLAY_NAME_CHANGES_PER_MONTH} changes left this month.` : ` You can change it ${DISPLAY_NAME_CHANGES_PER_MONTH} times a month.`}`
                : "Classmates will see this. It saves once account settings are switched on."
            )
          } error={displayProblem !== null}>
            <input
              id={ids.display}
              className="acct-input"
              value={draft.displayName}
              maxLength={DISPLAY_NAME_MAX}
              autoComplete="nickname"
              placeholder="What classmates call you"
              aria-invalid={displayProblem !== null}
              disabled={state === "loading"}
              onChange={(e) => set("displayName")(e.target.value)}
            />
          </Field>

          <Field id={ids.full} label="Full name" hint="Only you and the teachers of your own classes see this.">
            <input
              id={ids.full}
              className="acct-input"
              value={draft.fullName}
              maxLength={80}
              autoComplete="name"
              disabled={state === "loading"}
              onChange={(e) => set("fullName")(e.target.value)}
            />
          </Field>

          <Field id={ids.email} label="Email" hint={`Signed in with ${provider}. Your email is never shown to classmates.`}>
            <input id={ids.email} className="acct-input" value={email} readOnly />
          </Field>

          <Field id={ids.school} label="University">
            <input
              id={ids.school}
              className="acct-input"
              value={draft.institution}
              maxLength={120}
              autoComplete="organization"
              placeholder="University of Maryland"
              disabled={state === "loading"}
              onChange={(e) => set("institution")(e.target.value)}
            />
          </Field>

          {missingPath && state !== "loading" ? (
            <p className="acct-suggest" data-path-suggestion>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden style={{ flex: "none", color: "var(--bb-blue-ink)" }}>
                <path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3zM9.5 20.5h5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>
                <strong>Add your track and major</strong>
                Pre-health students see which reactions their entrance exam leans on, and your major helps Blueberry pick examples that fit.
              </span>
            </p>
          ) : null}

          <Field id={ids.track} label="Pre-health track">
            <select
              id={ids.track}
              className="acct-input"
              value={draft.preHealthTrack}
              disabled={state === "loading"}
              onChange={(e) => set("preHealthTrack")(e.target.value)}
            >
              <option value="">Choose one</option>
              {PRE_HEALTH_TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>

          <Field id={ids.major} label="Major">
            <input
              id={ids.major}
              className="acct-input"
              value={draft.major}
              maxLength={80}
              placeholder="Biology, Chemistry, Neuroscience…"
              disabled={state === "loading"}
              onChange={(e) => set("major")(e.target.value)}
            />
          </Field>

          <div className="acct-actions">
            <button type="submit" className="acct-btn" disabled={!dirty || state !== "ready" || displayProblem !== null}>
              {state === "saving" ? "Saving…" : "Save changes"}
            </button>
            {status ? (
              <p className="acct-status" role={status.error ? "alert" : "status"} data-error={status.error}>
                {status.text}
              </p>
            ) : null}
          </div>
        </form>
      </section>

      <DeleteAccount email={email} hasPassword={hasPassword} signOut={signOut} />
    </div>
  );
}

function Field({ id, label, hint, error = false, children }: { id: string; label: string; hint?: string; error?: boolean; children: ReactNode }) {
  return (
    <div className="acct-field">
      <label className="acct-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint ? (
        <p className="acct-hint" data-error={error} id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- delete -- */

/** How long the delete hold lasts (owner: "a 3 s hold"). */
export const DELETE_HOLD_MS = 3000;

type DeleteStage = "idle" | "armed" | "reauth" | "deleting" | "done";

/**
 * Hold, tap the trash can, sign in again, then the server. Each step can be
 * backed out of, and nothing leaves the browser until the last one.
 */
export function DeleteAccount({ email, hasPassword, signOut }: { email: string; hasPassword: boolean; signOut: () => void }) {
  const [stage, setStage] = useState<DeleteStage>("idle");
  const [error, setError] = useState<string | null>(null);

  async function confirmed() {
    setStage("deleting");
    setError(null);
    const result = await requestAccountDeletion(EMAIL);
    if (result.ok) {
      forgetAccount(email);
      setStage("done");
      signOut();
      return;
    }
    setError(result.message);
    setStage(result.reason === "reauth" ? "reauth" : "armed");
  }

  if (stage === "done") {
    return (
      <section className="acct-card acct-danger" role="status" data-delete-stage="done">
        <h2 className="acct-h2">Your account is deleted</h2>
        <p className="acct-quiet">Thanks for studying with Blueberry. Lessons you play from now on stay on this device.</p>
        <a href="#/home" className="acct-btn" style={{ marginTop: "0.9rem" }}>
          Done
        </a>
      </section>
    );
  }

  return (
    <section className="acct-card acct-danger" aria-labelledby="acct-delete-title" data-delete-stage={stage}>
      <h2 id="acct-delete-title" className="acct-h2">
        Delete account
      </h2>

      {stage === "idle" ? (
        <>
          <p className="acct-quiet" style={{ marginBottom: "0.8rem" }}>
            Removes your account and everything saved to it. This cannot be undone.
          </p>
          <HoldToConfirm
            holdMs={DELETE_HOLD_MS}
            onConfirm={() => setStage("armed")}
            confirmingLabel="Keep holding to delete…"
            className="acct-delete-hold"
            data-delete-hold
          >
            <span className="flex-1 text-left">Hold to delete account</span>
          </HoldToConfirm>
        </>
      ) : null}

      {stage === "armed" || stage === "deleting" ? (
        <>
          <p className="acct-quiet">Deleting removes, for good:</p>
          <ul className="acct-lose">
            <li>your lessons, streak, XP and achievements</li>
            <li>your cards, decks and saved settings</li>
            <li>your name, picture and school</li>
          </ul>
          <p className="acct-quiet" style={{ marginTop: "0.6rem" }}>
            A Pro subscription is cancelled with it, with no automatic refund. Lessons you have played on this device stay here.
          </p>
          {error ? (
            <p className="acct-status" role="alert" data-error style={{ marginTop: "0.6rem" }}>
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="acct-trash"
            aria-label="Delete my account"
            data-delete-trash
            disabled={stage === "deleting"}
            onClick={() => {
              setError(null);
              setStage("reauth");
            }}
          >
            <TrashIcon />
          </button>
          <p className="acct-quiet" style={{ textAlign: "center", marginTop: "0.5rem" }}>
            Tap the trash can to continue
          </p>
          <div className="acct-actions" style={{ justifyContent: "center" }}>
            <button type="button" className="acct-link" onClick={() => setStage("idle")}>
              Keep my account
            </button>
          </div>
        </>
      ) : null}

      {stage === "reauth" ? (
        <Reauth
          email={email}
          hasPassword={hasPassword}
          error={error}
          onCancel={() => {
            setError(null);
            setStage("idle");
          }}
          onDone={() => void confirmed()}
        />
      ) : null}
    </section>
  );
}

/** Sign in again: the password if the account has one, or a six-digit code. */
function Reauth({
  email,
  hasPassword,
  error: outerError,
  onCancel,
  onDone,
}: {
  email: string;
  hasPassword: boolean;
  error: string | null;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"password" | "code">(hasPassword ? "password" : "code");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(outerError);
  const ids = { pw: useId(), code: useId() };

  async function run(task: () => Promise<{ error?: string }>, after: () => void) {
    setBusy(true);
    setError(null);
    const { error: e } = await task();
    setBusy(false);
    if (e) setError(e);
    else after();
  }

  return (
    <form
      className="acct-form"
      data-reauth
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "password") void run(() => signInWithEmail(email, password), onDone);
        else if (!sent) void run(() => sendEmailCode(email), () => setSent(true));
        else void run(() => verifyEmailCode(email, code), onDone);
      }}
    >
      <p className="acct-quiet">
        Last step: sign in again as <strong>{email}</strong> so we know it is you.
      </p>
      {mode === "password" ? (
        <div className="acct-field">
          <label className="acct-label" htmlFor={ids.pw}>
            Password
          </label>
          <input
            id={ids.pw}
            className="acct-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
          />
        </div>
      ) : sent ? (
        <div className="acct-field">
          <label className="acct-label" htmlFor={ids.code}>
            Six-digit code from your email
          </label>
          <input
            id={ids.code}
            className="acct-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
            autoFocus
          />
        </div>
      ) : null}
      {error ? (
        <p className="acct-status" role="alert" data-error>
          {error}
        </p>
      ) : null}
      <div className="acct-actions">
        <button
          type="submit"
          className="acct-btn acct-btn--danger"
          disabled={busy || (mode === "code" && sent && code.length < 6)}
        >
          {busy ? "One moment…" : mode === "password" || sent ? "Delete my account" : "Email me a code"}
        </button>
        <button type="button" className="acct-link" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {hasPassword ? (
        <button
          type="button"
          className="acct-link"
          onClick={() => {
            setError(null);
            setMode(mode === "password" ? "code" : "password");
          }}
        >
          {mode === "password" ? "Use an emailed code instead" : "Use my password instead"}
        </button>
      ) : null}
    </form>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9.5 7V4.8c0-.4.4-.8.8-.8h3.4c.4 0 .8.4.8.8V7M6.5 7l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8L17.5 7M10 11v6M14 11v6" />
    </svg>
  );
}

export default AccountSettings;
