"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, InputHTMLAttributes, ReactNode } from "react";
import { BlueberryMark } from "@/components/ui/blueberry-mark";
import { GoogleDirectButton } from "@/components/ui/google-direct-button";
import {
  sendEmailCode,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  verifyEmailCode,
} from "@/lib/useSupabaseSession";
import { isReducedMotion } from "@/lib/motionPref";
import "./glass-auth-card.css";

/**
 * The one sign-in card, on every page that asks you to sign in (owner, 17 Dec 2026).
 *
 * Adapted from a pasted liquid-glass component: the lens outline with its two cut
 * corners, the rim and the reflections are kept; the serif title, the Apple button
 * and the long shard animation between modes are gone. What it does is unchanged
 * from the card it replaces: Google, email and password, create an account, and a
 * six-digit emailed code for anyone without a password (which is also how a
 * forgotten password is handled, because a reset link would have to land on a real
 * URL and this site routes on the hash; see `sendEmailCode`).
 *
 * Four modes:
 * - signin and signup, the two the sign-in page opens on;
 * - reset, "sign in with a code", reached from Forgot password;
 * - stillyou, the check after a month away (lib/stillYou.ts), with the email
 *   already filled in.
 *
 * Continue as guest is in every mode (owner, 17 Dec), grey and last, so signing
 * in still reads as the suggestion.
 */

export type GlassAuthMode = "signin" | "signup" | "reset" | "stillyou";

/** After the form: waiting on a typed code, or on a confirmation link. */
type Step = "form" | "code" | "sent";

type Notice = { text: string; isError: boolean } | null;

export interface GlassAuthCardProps {
  initialMode?: GlassAuthMode;
  /**
   * Filled in for "Still you?", where it cannot be changed, and for Switch
   * account (AccountSwitcher), where it can.
   */
  email?: string;
  /** Continue as guest. The page decides where a guest goes. */
  onGuest: () => void;
  /**
   * Called when a password or code sign-in succeeds. The sign-in page needs
   * nothing here, because the session changing moves it on; "Still you?" uses it
   * to close. Google leaves the page, so it never calls this.
   */
  onSignedIn?: () => void;
  /** "Not you? Sign out", shown only in stillyou mode. */
  onNotYou?: () => void;
  /** A line the page adds above the form, such as the staff note. */
  note?: ReactNode;
  className?: string;
}

const COPY: Record<GlassAuthMode, { title: string; action: string }> = {
  signin: { title: "Sign in", action: "Sign in" },
  signup: { title: "Create your account", action: "Create account" },
  reset: { title: "Sign in with a code", action: "Email me a code" },
  stillyou: { title: "Still you?", action: "Sign in" },
};

export function GlassAuthCard({
  initialMode = "signin",
  email: fixedEmail,
  onGuest,
  onSignedIn,
  onNotYou,
  note,
  className = "",
}: GlassAuthCardProps) {
  const [mode, setMode] = useState<GlassAuthMode>(initialMode);
  const [step, setStep] = useState<Step>("form");
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<"form" | "google" | "code" | null>(null);
  // Kept across modes, so switching to create an account keeps what was typed.
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("University of Maryland");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  // The fade plays on a switch, never on the first paint.
  const [faded, setFaded] = useState(false);
  const mounted = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const titleId = useId();
  const stillYou = mode === "stillyou";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // After a switch, focus the new title so a screen reader announces where you are.
  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [mode, step]);

  function go(next: GlassAuthMode, nextStep: Step = "form") {
    if (busy) return;
    moveFocus.current = true;
    setFaded(true);
    setNotice(null);
    setPassword("");
    setConfirmation("");
    setCode("");
    setMode(next);
    setStep(nextStep);
  }

  /** Runs one request, showing its error in the card. Returns true when it worked. */
  async function run(kind: "form" | "google" | "code", task: () => Promise<{ error?: string }>) {
    if (busy) return false;
    setBusy(kind);
    setNotice(null);
    try {
      const { error } = await task();
      if (!mounted.current) return !error;
      if (error) setNotice({ text: error, isError: true });
      return !error;
    } catch {
      if (mounted.current) setNotice({ text: "Something went wrong. Please try again.", isError: true });
      return false;
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  const sendCode = (createIfMissing: boolean) =>
    void run("code", () =>
      sendEmailCode(email.trim(), {
        createIfMissing,
        fullName: createIfMissing ? name.trim() : undefined,
        institution: createIfMissing ? institution : undefined,
      }),
    ).then((ok) => ok && go(mode, "code"));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (step === "code") {
      void run("form", () => verifyEmailCode(address, code)).then((ok) => ok && onSignedIn?.());
      return;
    }
    if (mode === "reset") return sendCode(false);
    if (mode === "signup") {
      const field = event.currentTarget.elements.namedItem("confirmation") as HTMLInputElement | null;
      if (field && confirmation !== password) {
        field.setCustomValidity("Type the same password in both boxes.");
        field.reportValidity();
        return;
      }
      void (async () => {
        if (busy) return;
        setBusy("form");
        setNotice(null);
        const result = await signUpWithEmail({ email: address, password, fullName: name.trim(), institution });
        if (!mounted.current) return;
        setBusy(null);
        if (result.error) return setNotice({ text: result.error, isError: true });
        // With confirmation on, the account waits for a link in the inbox.
        if (result.needsConfirmation) go("signup", "sent");
      })();
      return;
    }
    void run("form", () => signInWithEmail(address, password)).then((ok) => ok && onSignedIn?.());
  }

  const google = () =>
    // On success the browser leaves for Google, so there is nothing to reset.
    // "Still you?" and Switch account both arrive with an address: suggest it in
    // Google's chooser so the right account is the first one offered.
    void run("google", () => signInWithGoogle(fixedEmail && email ? { loginHint: email } : undefined));

  const disabled = busy !== null;
  const title = step === "code" || step === "sent" ? "Check your email" : COPY[mode].title;

  return (
    <TiltStage>
      <section
        className={`ga-card ${className}`.trim()}
        aria-labelledby={titleId}
        data-mode={mode}
        data-step={step}
      >
        <GlassOptics />
        <div className="ga-content" key={`${mode}-${step}`} data-fade={faded}>
          <header className="ga-head">
            <BlueberryMark eyes className="ga-mark" />
            <h1 ref={heading} className="ga-title" id={titleId} tabIndex={-1}>
              {title}
            </h1>
            <p className="ga-subtitle">
              <Subtitle mode={mode} step={step} email={email} />
            </p>
          </header>

          {note && step === "form" && <div className="ga-note">{note}</div>}

          {step === "sent" ? null : step === "code" ? (
            <form className="ga-form" aria-label="Enter the code" aria-busy={busy === "form"} onSubmit={submit}>
              <Field
                label="Six-digit code"
                name="code"
                value={code}
                onValue={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                inputClassName="ga-code"
                disabled={disabled}
                autoFocus
              />
              <button type="submit" className="ga-submit" disabled={disabled || code.length < 6}>
                {busy === "form" ? "One moment…" : "Verify and continue"}
              </button>
            </form>
          ) : (
            <>
              {mode !== "reset" && (
                <>
                  <GoogleDirectButton
                    {...(fixedEmail && email ? { loginHint: email } : {})}
                    onError={(text) => setNotice({ text, isError: true })}
                    {...(onSignedIn ? { onSignedIn } : {})}
                    fallback={
                      <button
                        type="button"
                        className="ga-google"
                        onClick={google}
                        disabled={disabled}
                        aria-busy={busy === "google"}
                        data-track="signin.google"
                        data-cta
                      >
                        <GoogleMark />
                        <span>{busy === "google" ? "Opening Google…" : "Continue with Google"}</span>
                      </button>
                    }
                  />
                  <div className="ga-divider">
                    <span>or use your email</span>
                  </div>
                </>
              )}

              <form
                className="ga-form"
                aria-label={COPY[mode].action}
                aria-busy={busy === "form"}
                onSubmit={submit}
                onInput={(event) => {
                  const field = event.currentTarget.elements.namedItem("confirmation") as HTMLInputElement | null;
                  field?.setCustomValidity("");
                }}
              >
                {mode === "signup" && (
                  <>
                    {/* Both go into the account's metadata, which the signup trigger
                        copies into the profile. The names must match the migration. */}
                    <Field label="Full name" icon="person" name="name" value={name} onValue={setName}
                      autoComplete="name" placeholder="Your name" disabled={disabled} />
                    {/* Privacy, said where the name is asked for (owner, 17 Dec 2026). */}
                    <p className="ga-fine" data-privacy-note>
                      Only teachers of your own classes see your full name. Classmates see a display name you choose.
                    </p>
                    <Field label="School" icon="school" name="institution" value={institution} onValue={setInstitution}
                      autoComplete="organization" placeholder="Your school" disabled={disabled} optional />
                  </>
                )}
                <Field
                  label="Email"
                  icon="mail"
                  name="email"
                  type="email"
                  value={email}
                  onValue={setEmail}
                  autoComplete={mode === "signup" ? "email" : "username"}
                  placeholder="you@terpmail.umd.edu"
                  disabled={disabled}
                  readOnly={stillYou && Boolean(fixedEmail)}
                />
                {(mode === "signin" || mode === "stillyou") && (
                  <Field
                    label="Password"
                    icon="lock"
                    name="password"
                    type="password"
                    value={password}
                    onValue={setPassword}
                    autoComplete="current-password"
                    placeholder="Your password"
                    disabled={disabled}
                    aside={
                      stillYou ? undefined : (
                        <button type="button" className="ga-text-button" onClick={() => go("reset")} disabled={disabled}>
                          Forgot password?
                        </button>
                      )
                    }
                  />
                )}
                {mode === "signup" && (
                  <div className="ga-pair">
                    <Field label="Password" icon="lock" name="password" type="password" value={password} onValue={setPassword}
                      autoComplete="new-password" minLength={8} disabled={disabled} />
                    <Field label="Again" icon="lock" name="confirmation" type="password" value={confirmation}
                      onValue={setConfirmation} autoComplete="new-password" disabled={disabled} />
                  </div>
                )}
                <button type="submit" className="ga-submit" disabled={disabled} data-track="signin.email" data-cta>
                  <span>{busy === "form" || (mode === "reset" && busy === "code") ? "One moment…" : COPY[mode].action}</span>
                  <ArrowIcon />
                </button>
                {/* No password and no redirect: a code typed into this page. */}
                {(mode === "signup" || mode === "stillyou") && (
                  <button type="button" className="ga-text-button" disabled={disabled || !email.trim()}
                    onClick={() => sendCode(mode === "signup")}>
                    {busy === "code" ? "Sending…" : "Email me a six-digit code instead"}
                  </button>
                )}
              </form>
            </>
          )}

          {notice && (
            <p className="ga-status" role={notice.isError ? "alert" : "status"} data-error={notice.isError}>
              {notice.text}
            </p>
          )}

          <button type="button" className="ga-guest" onClick={onGuest} data-guest disabled={busy === "form"}>
            Continue as guest
          </button>

          <p className="ga-switch">
            <SwitchLine mode={mode} step={step} disabled={disabled} go={go} onNotYou={onNotYou} />
          </p>
        </div>
      </section>
    </TiltStage>
  );
}

export default GlassAuthCard;

function Subtitle({ mode, step, email }: { mode: GlassAuthMode; step: Step; email: string }) {
  if (step === "code") return <>We sent a six-digit code to <strong>{email}</strong>.</>;
  if (step === "sent") return <>Open the link we sent to <strong>{email}</strong>. It brings you back signed in.</>;
  if (mode === "signin") return <><strong>You do not need a password.</strong> Continue with Google and you are done.</>;
  if (mode === "signup") return <>Google is the quickest way in. An email and password works too.</>;
  if (mode === "reset") return <>No password needed. We will email you a six-digit code to sign in with.</>;
  return <>It has been a while. Sign in again{email ? <> as <strong>{email}</strong></> : null} to carry on.</>;
}

function SwitchLine({ mode, step, disabled, go, onNotYou }: {
  mode: GlassAuthMode;
  step: Step;
  disabled: boolean;
  go: (next: GlassAuthMode, step?: Step) => void;
  onNotYou?: () => void;
}) {
  if (step !== "form") {
    return (
      <button type="button" className="ga-text-button" disabled={disabled} onClick={() => go(mode)}>
        Use a different email
      </button>
    );
  }
  if (mode === "stillyou") {
    return onNotYou ? (
      <>Not you?{" "}<button type="button" className="ga-text-button" onClick={onNotYou}>Sign out</button></>
    ) : null;
  }
  if (mode === "signin") {
    return <>New here?{" "}<button type="button" className="ga-text-button" disabled={disabled} onClick={() => go("signup")}>Create an account</button></>;
  }
  return (
    <>
      {mode === "reset" ? "Remember your password?" : "Have an account?"}{" "}
      <button type="button" className="ga-text-button" disabled={disabled} onClick={() => go("signin")}>Sign in</button>
    </>
  );
}

/* ------------------------------------------------------------------ fields */

type FieldIcon = "mail" | "lock" | "person" | "school";

function Field({
  label,
  icon,
  value,
  onValue,
  type = "text",
  aside,
  optional,
  inputClassName,
  ...input
}: {
  label: string;
  icon?: FieldIcon;
  value: string;
  onValue: (value: string) => void;
  aside?: ReactNode;
  optional?: boolean;
  inputClassName?: string;
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "name" | "type" | "autoComplete" | "placeholder" | "disabled" | "readOnly" | "minLength" | "inputMode" | "autoFocus"
>) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secret = type === "password";
  return (
    <div className="ga-field">
      <div className="ga-label-row">
        <label className="ga-label" htmlFor={id}>{label}</label>
        {aside}
      </div>
      <span className="ga-input-wrap">
        {icon && <Icon name={icon} />}
        <input
          id={id}
          {...input}
          className={inputClassName}
          value={value}
          onChange={(e) => onValue(e.target.value)}
          required={!optional}
          type={secret && visible ? "text" : type}
        />
        {secret && (
          <button
            type="button"
            className="ga-eye"
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            aria-controls={id}
            disabled={input.disabled}
            onClick={() => setVisible(!visible)}
          >
            <Icon name={visible ? "eyeOff" : "eye"} />
          </button>
        )}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ tilt */

/**
 * The tilt, at about a fifth of the pasted component's travel (owner: "maybe too
 * much movement in the card"). A mouse only: nothing on touch, and nothing when
 * reduced motion is on, by the OS or by the site's own switch.
 */
const TILT = 0.14;
const GLARE = 0.6;
const poseProperties = ["--ga-pitch", "--ga-yaw", "--ga-light-x", "--ga-light-y"];

function TiltStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = ref.current;
    if (!stage || typeof window.matchMedia !== "function") return;
    const fine = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
    let frame = 0;
    let point: { x: number; y: number } | null = null;

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      point = null;
      for (const name of poseProperties) stage.style.removeProperty(name);
    };
    const draw = () => {
      frame = 0;
      if (!point) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const u = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
      stage.style.setProperty("--ga-pitch", ((0.5 - v) * 18 * TILT).toFixed(2) + "deg");
      stage.style.setProperty("--ga-yaw", ((u - 0.5) * 26 * TILT).toFixed(2) + "deg");
      stage.style.setProperty("--ga-light-x", (27 + (u * 100 - 27) * GLARE).toFixed(1) + "%");
      stage.style.setProperty("--ga-light-y", (33 + (v * 100 - 33) * GLARE).toFixed(1) + "%");
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !fine.matches || isReducedMotion()) return reset();
      point = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    };

    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    return () => {
      reset();
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);

  return <div className="ga-stage" ref={ref}>{children}</div>;
}

/* ------------------------------------------------------------------ optics */

// Fixed-radius corners and a 45-degree cut stay true as the card changes height.
function lensPath(w: number, h: number, cut: number, inset = 1) {
  const x = w - inset;
  const y = h - inset;
  const radius = Math.max(4, 25 - inset);
  const bevel = 7;
  const notch = cut + inset * (Math.SQRT2 - 1);
  return [
    `M ${notch + bevel} ${inset}`, `H ${x - radius}`, `Q ${x} ${inset} ${x} ${inset + radius}`,
    `V ${h - notch - bevel}`, `Q ${x} ${h - notch} ${x - bevel} ${h - notch + bevel}`,
    `L ${w - notch + bevel} ${y - bevel}`, `Q ${w - notch} ${y} ${w - notch - bevel} ${y}`,
    `H ${inset + radius}`, `Q ${inset} ${y} ${inset} ${y - radius}`,
    `V ${notch + bevel}`, `Q ${inset} ${notch} ${inset + bevel} ${notch - bevel}`,
    `L ${notch - bevel} ${inset + bevel}`, `Q ${notch} ${inset} ${notch + bevel} ${inset} Z`,
  ].join(" ");
}

const SHARD = "M 17 2 H 47 Q 56 2 49 9 L 10 48 Q 2 56 2 46 V 18 Q 2 2 17 2 Z";

/** A gradient stop whose colour is a CSS variable, so the theme switch repaints it. */
const stop = (offset: number, color: string, opacity: number) => (
  <stop offset={offset} style={{ stopColor: `var(${color})`, stopOpacity: opacity }} />
);

function GlassOptics() {
  const ref = useRef<HTMLDivElement>(null);
  const id = "ga-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [[width, height], setSize] = useState([440, 560]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const w = element.clientWidth;
      const h = element.clientHeight;
      if (!w || !h) return;
      setSize((previous) => (previous[0] === w && previous[1] === h ? previous : [w, h]));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cut = Math.min(56, width * 0.14);
  const perimeter = lensPath(width, height, cut);
  const bevel = Math.min(14, width * 0.029);
  const innerEdge = lensPath(width, height, cut, bevel);
  const lensEdge = perimeter + " " + innerEdge;

  return (
    <div className="ga-optics" ref={ref} aria-hidden="true" style={{ "--ga-shard-size": cut - 6 + "px" } as CSSProperties}>
      <svg className="ga-defs" width="0" height="0" focusable="false">
        <defs>
          <clipPath id={id + "-shape"}><path d={perimeter} /></clipPath>
          <clipPath id={id + "-core"}><path d={innerEdge} /></clipPath>
          <clipPath id={id + "-edge"}><path d={lensEdge} clipRule="evenodd" /></clipPath>
          <filter id={id + "-bend"} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .016" numOctaves="2" seed="7" result="surface" />
            <feDisplacementMap in="SourceGraphic" in2="surface" scale="46" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <linearGradient id={id + "-rim"} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
            {stop(0, "--ga-rim-hi", 0.95)}
            {stop(0.15, "--ga-rim-mid", 0.7)}
            {stop(0.37, "--ga-rim-lo", 0.35)}
            {stop(0.52, "--ga-rim-hi", 0.8)}
            {stop(0.68, "--ga-rim-lo", 0.3)}
            {stop(0.87, "--ga-rim-mid", 0.7)}
            {stop(1, "--ga-rim-hi", 0.95)}
          </linearGradient>
          <linearGradient id={id + "-gem"} x1=".08" y1="0" x2=".86" y2="1" gradientUnits="objectBoundingBox">
            {stop(0, "--ga-rim-hi", 0.45)}
            {stop(0.17, "--ga-rim-mid", 0.3)}
            {stop(0.41, "--ga-rim-lo", 0.4)}
            {stop(0.7, "--ga-rim-mid", 0.25)}
            {stop(0.84, "--ga-rim-hi", 0.8)}
            {stop(1, "--ga-rim-hi", 0.4)}
          </linearGradient>
        </defs>
      </svg>
      <svg className="ga-back-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" style={{ stroke: "var(--ga-rim-dark)" }} strokeWidth="3" strokeOpacity=".35" />
      </svg>
      <div className="ga-shell" style={{ clipPath: `url(#${id}-core)` }} />
      <div className="ga-bent-light" style={{ clipPath: `url(#${id}-edge)`, backdropFilter: `url(#${id}-bend)` }} />
      <svg className="ga-glaze" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill={`url(#${id}-gem)`} opacity=".18" />
        <path d={lensEdge} fillRule="evenodd" fill={`url(#${id}-gem)`} opacity=".5" />
      </svg>
      <div className="ga-face" style={{ clipPath: `url(#${id}-shape)` }}>
        <div className="ga-reflections" />
      </div>
      <div className="ga-refraction" style={{ clipPath: `url(#${id}-edge)` }} />
      <svg className="ga-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.5" />
        <path d={innerEdge} fill="none" stroke={`url(#${id}-rim)`} strokeOpacity=".4" strokeWidth=".8" />
      </svg>
      {(["tl", "br"] as const).map((corner) => (
        <div key={corner} className={`ga-shard ga-shard--${corner}`}>
          <svg viewBox="0 0 56 56" focusable="false">
            <path d={SHARD} fill={`url(#${id}-gem)`} stroke={`url(#${id}-rim)`} strokeWidth="1.25" />
          </svg>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ icons */

const strokeIcons = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4.5 7 6.4 5a1.8 1.8 0 0 0 2.2 0l6.4-5" /></>,
  lock: <><rect x="4.5" y="10" width="15" height="11" rx="3" /><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" /></>,
  person: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20v-1.3c0-3 3.4-5.4 7.5-5.4s7.5 2.4 7.5 5.4V20" /></>,
  school: <><path d="m2 9 10-5 10 5-10 5Z" /><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" /></>,
  eye: <><path d="M2 12s3.4-6.4 10-6.4S22 12 22 12s-3.4 6.4-10 6.4S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
  eyeOff: <><path d="m3 3 18 18M9.6 5.9A12 12 0 0 1 12 5.6c6.6 0 10 6.4 10 6.4a16 16 0 0 1-3.1 3.8M6.1 7A17.4 17.4 0 0 0 2 12s3.4 6.4 10 6.4a11.6 11.6 0 0 0 5.1-1.3" /></>,
} satisfies Record<string, ReactNode>;

function Icon({ name }: { name: keyof typeof strokeIcons }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {strokeIcons[name]}
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </svg>
  );
}

/* Google's mark in its own colours, inline: an image from a CDN is a request that
   can fail and a third party that learns who visits this page. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.6 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C39.9 36.9 44 31 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}
