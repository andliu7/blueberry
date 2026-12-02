/**
 * The paywall test preview's steps. Pure, like onboarding/flow.ts: no React, no DOM, no clock.
 * Each step is a hash (#/app/pro/<step>), so the browser back button walks it.
 */

export const PRO_STEPS = ["offer", "plans", "checkout", "done", "cancelled"] as const;
export type ProStep = (typeof PRO_STEPS)[number];

/** Anything that is not a step lands on the offer, never on a blank screen. */
export function normalizeStep(raw: string): ProStep {
  return (PRO_STEPS as readonly string[]).includes(raw) ? (raw as ProStep) : "offer";
}

/**
 * Where a step may be shown. The checkout needs a picked plan, and a reload or
 * a typed hash arrives with none, so it falls back to the plans.
 */
export function resolveStep(step: ProStep, hasPlan: boolean): ProStep {
  return step === "checkout" && !hasPlan ? "plans" : step;
}

/** The screen the back arrow leads to. Null means "leave the preview". */
export function backStep(step: ProStep): ProStep | null {
  switch (step) {
    case "plans":
      return "offer";
    case "checkout":
      return "plans";
    default:
      return null;
  }
}
