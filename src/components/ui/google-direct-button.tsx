import { useEffect, useRef, useState, type ReactNode } from "react";
import { forgetGis, loadGis, type GoogleIdApi } from "@/lib/useGoogleAuth";
import { signInWithGoogleToken } from "@/lib/useSupabaseSession";

/**
 * Google's own sign-in button (owner, 29 Dec 2026: no scrambled address on the
 * Google screen).
 *
 * The usual button sends people through the Supabase project address, and Google
 * prints that address on its screen. This one asks Google from our own page, so
 * the scrambled address is never part of the trip.
 *
 * Off until VITE_GOOGLE_SIGNIN_CLIENT_ID is set. It must be the same client the
 * Supabase Google provider uses, with this site listed under "Authorized
 * JavaScript origins" in Google Cloud. Whenever it cannot be drawn, `fallback`
 * (the usual button) shows instead, so nobody is left without a way in.
 */
export const GOOGLE_SIGNIN_CLIENT_ID = import.meta.env.VITE_GOOGLE_SIGNIN_CLIENT_ID as string | undefined;

/** A one-time value. Google signs the hash, Supabase checks it against the original. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return { raw, hashed: hex(new Uint8Array(digest)) };
}

/** Google refuses its button inside an app's built-in browser. */
const inNativeApp = (): boolean =>
  (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

export function GoogleDirectButton({
  fallback,
  loginHint,
  onError,
  onSignedIn,
}: {
  readonly fallback: ReactNode;
  readonly loginHint?: string;
  readonly onError: (message: string) => void;
  readonly onSignedIn?: () => void;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(() => !GOOGLE_SIGNIN_CLIENT_ID || inNativeApp());
  // Read through a ref, so a re-render of the card does not redraw Google's button.
  const latest = useRef({ onError, onSignedIn });
  latest.current = { onError, onSignedIn };

  useEffect(() => {
    if (failed) return;
    let live = true;
    void (async () => {
      try {
        const [nonce] = await Promise.all([makeNonce(), loadGis()]);
        const google = (window as unknown as { google?: GoogleIdApi }).google;
        if (!live) return;
        if (!google || !slot.current) throw new Error("Google sign-in unavailable");
        // Google keeps one setup per page. The deck uploader has to redo its own later.
        forgetGis();
        google.accounts.id.initialize({
          client_id: GOOGLE_SIGNIN_CLIENT_ID!,
          nonce: nonce.hashed,
          use_fedcm_for_button: true,
          ...(loginHint ? { login_hint: loginHint } : {}),
          callback: ({ credential }) => {
            void signInWithGoogleToken(credential, nonce.raw).then((result) => {
              if (result.error) latest.current.onError(result.error);
              else latest.current.onSignedIn?.();
            });
          },
        });
        google.accounts.id.renderButton(slot.current, {
          theme: document.documentElement.classList.contains("dark") ? "filled_black" : "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.min(400, Math.max(200, slot.current.clientWidth)),
        });
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [failed, loginHint]);

  return failed ? <>{fallback}</> : <div ref={slot} className="ga-google-direct" />;
}
