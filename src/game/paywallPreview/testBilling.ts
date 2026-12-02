/**
 * The stand-in for billing in the test preview: three made-up prices and a
 * checkout that goes nowhere. This file is the ONLY place a test amount is
 * written, and the folder it sits in is dropped from every production build.
 *
 * THE SEAM FOR REAL STRIPE (design section 7). The paywall screens never talk
 * to billing. They take one `BillingPort`. Today the only port is the test one
 * below. Going live is a second port, built outside this folder:
 *
 *   prices, loading   from the plan price hook in src/lib/billing.ts, which
 *                     reads the `stripe-prices` Edge Function
 *   begin(plan)       the checkout call in the same file, which sends the plan
 *                     KEY only to the `stripe-checkout` Edge Function
 *
 * The server looks the price up from the key and checks who is asking
 * (supabase/functions/_shared/checkoutGate.ts). `stripe-webhook` writes the
 * entitlement row. The browser never sends an amount and never grants access.
 * The live "done" screen must read the entitlement row, not the return address.
 */
import type { CheckoutResult, PlanKey, PlanPrice } from "@/lib/billing";

export interface BillingPort {
  readonly mode: "test-preview" | "live";
  /** Empty means "not on sale yet". */
  readonly prices: readonly PlanPrice[];
  readonly loading: boolean;
  /** The plan KEY only, never an amount. */
  begin(plan: PlanKey): Promise<CheckoutResult>;
}

/**
 * Three made-up prices, in the shape `stripe-prices` returns. They are NOT a
 * decision: real prices are the owner's call and live in Stripe. They are only
 * made to agree with each other (a year costs less per month than the pass,
 * and the pass less than paying monthly), so the plan cards can be judged as a
 * real offer would be. The strip says they are made up. Order: semester pass
 * first (design 12.4).
 */
export const TEST_PRICES: readonly PlanPrice[] = [
  { plan: "semester_pass", label: "Semester pass", kind: "pass", amount: 2400, currency: "usd", interval: null, lastsMonths: 6 },
  { plan: "pro_monthly", label: "Pro, monthly", kind: "subscription", amount: 600, currency: "usd", interval: "month", lastsMonths: null },
  { plan: "pro_yearly", label: "Pro, yearly", kind: "subscription", amount: 3600, currency: "usd", interval: "year", lastsMonths: null },
];

/**
 * What a plan costs per month, in the smallest currency unit. The screen shows
 * this next to a yearly or pass price, worked out here and never typed.
 */
export function perMonth(price: PlanPrice): number {
  if (price.interval === "year") return Math.round(price.amount / 12);
  if (price.lastsMonths !== null && price.lastsMonths > 0) return Math.round(price.amount / price.lastsMonths);
  return price.amount;
}

/** The fake checkout: an address inside the preview, for any plan. Nothing is charged. */
export function fakeCheckout(_plan: PlanKey): string {
  return "#/app/pro/checkout";
}

export const testBillingPort: BillingPort = {
  mode: "test-preview",
  prices: TEST_PRICES,
  loading: false,
  begin: (plan) => Promise.resolve({ ok: true, url: fakeCheckout(plan) }),
};
