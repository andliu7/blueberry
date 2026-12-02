/**
 * Who may see the paywall test preview (documentation/designs/onboarding-paywall-test.md, section 5).
 *
 * Pure, and it holds no preview content, so it ships. It is the RUNTIME lock.
 * The other lock is the bundler: each import site writes `import.meta.env.DEV`
 * on the same statement as its dynamic import, so a production build drops the
 * preview chunk. Both must hold. A dev server opened from another machine fails
 * the hostname check, and a production build served from localhost fails DEV.
 */
import { isLocalHost } from "@/lib/appGate";

export interface PreviewGateInput {
  /** `import.meta.env.DEV`, passed in so a test can drive both values. */
  readonly dev: boolean;
  /** `window.location.hostname`. Exact match only. */
  readonly hostname: string;
}

export function previewAllowed({ dev, hostname }: PreviewGateInput): boolean {
  return dev === true && isLocalHost(hostname);
}

/**
 * Whether the first-lesson offer may open the preview on its own.
 *
 * False when the address carries a `flags` parameter, with or without a value.
 * Capture scripts and critics already pass `?flags=`, so their screenshots keep
 * showing the sheet production shows.
 */
export function autoOfferAllowed({ dev, hostname, search }: PreviewGateInput & { readonly search: string }): boolean {
  if (!previewAllowed({ dev, hostname })) return false;
  return !new URLSearchParams(search).has("flags");
}
