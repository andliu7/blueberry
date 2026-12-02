import { useState } from "react";
import { BookOpen, Check, Loader2, Sparkles, Ticket, User } from "lucide-react";
import * as PricingCard from "@/components/ui/pricing-card";
import { useAuth } from "@/lib/AuthContext";
import { trackChoice } from "@/lib/analytics";
import {
  CHECKOUT_REFUSALS,
  formatPrice,
  startCheckout,
  useEntitlements,
  usePlanPrices,
  type PlanKey,
  type PlanPrice,
} from "@/lib/billing";

/**
 * The tiers, shown in Subscriptions and at the top of Profile.
 *
 * **The prices are still not invented, they are now read.** Every number on
 * these cards comes from `stripe-prices`, which asks Stripe. Typing "$6" in
 * here would make this file the one place on the site that can be out of date
 * about money; see `documentation/STRIPE.md`.
 *
 * **A paid tier Stripe cannot quote gets no column.** It used to get one, with
 * "TBD" where the price goes, sitting in the row next to tiers that can be
 * bought. A card shaped like a product, priced "TBD", is a product the site is
 * pretending to sell. Today Stripe has no products at all, so the row is the
 * two free tiers plus one card that says work is coming and names no price.
 *
 * Which card is marked current comes from the Supabase session and from the
 * entitlements the Stripe webhook wrote, so the panel reflects the actual
 * state. It used to come from `useGoogleAuth`, which is the old Google-only
 * path the rest of the site left behind: somebody signed in through Supabase
 * saw "Open site" and was offered an account they already had.
 */

type Plan = {
  id: "open" | "member" | "pro" | "pass" | "coming";
  /** The Stripe plan key, for the tiers that are bought. */
  buys?: PlanKey;
  icon: React.ReactNode;
  name: string;
  description: string;
  /**
   * The price when Stripe is not the one saying it, which now only means "Free".
   * A paid tier has none: without a Stripe price it is not shown at all, so
   * there is nothing for it to fall back to.
   */
  fallbackPrice?: string;
  fallbackPeriod?: string;
  features: string[];
  /** Shown below the divider: what this tier adds that the one before it lacks. */
  adds?: string[];
};

const PLANS: Plan[] = [
  {
    id: "open",
    icon: <BookOpen />,
    name: "Open site",
    description: "Works today without an account.",
    fallbackPrice: "Free",
    features: [
      "Every study deck",
      "Reference decks: pKa, IR, NMR, resonance",
      "Ratings and notes, held in this browser",
      "The focus timer and the break room",
      "Lessons as they are written",
    ],
  },
  {
    id: "member",
    icon: <User />,
    name: "Member",
    description: "An account, so the site knows which course you are taking.",
    fallbackPrice: "Free",
    features: ["Everything in the open site"],
    // THESE TWO LINES CONTRADICTED THE TERMS PAGE, and Terms was the true one.
    //
    // Removed 2026-09-28: "Progress that follows you between machines" and
    // "Your ratings and notes backed up". Nothing in the client writes progress
    // anywhere. The Supabase tables built for it, mechanism_attempts, user_decks
    // and user_cards, have no reads and no writes, and TermsPage states plainly
    // that "Ratings, notes, the focus timer and your display picture are kept in
    // your own browser and are not sent anywhere". So the same site promised
    // sync on the page that takes money and denied it on the page that is
    // legally binding.
    //
    // The description said "your progress is not tied to one browser", which is
    // the same claim in other words, and it went too. What an account actually
    // does today is create a row with an email, a name and a role, and carry the
    // course you picked. That is what it now says.
    //
    // PUT THEM BACK IN THE COMMIT THAT SHIPS SYNC, not before. A promise that
    // waits for the feature costs nothing; a promise that ships first is the
    // kind of thing a student notices once and never trusts again.
    adds: ["An onboarding quiz that sets the site up around your course"],
  },
  {
    id: "pro",
    buys: "pro_monthly",
    icon: <Sparkles />,
    name: "Pro",
    description: "The parts that cost something to run.",
    features: ["Everything in Member"],
    // EVERY LINE HERE IS A PROMISE THAT GOES LIVE THE MOMENT A STRIPE PRICE
    // EXISTS. This card is filtered out today because Stripe cannot quote it, so
    // the filter is the only thing keeping these off the page, and it stops
    // protecting you the instant the price is created. Checked 2026-09-24 and
    // trimmed to what actually ships: the game's arrow trainer grades arrows as they
    // are drawn, and importFile.ts brings in notes from our JSON and from
    // delimited text. Removed "A syllabus, so the site knows when your exams
    // are", which does not exist anywhere in src, and narrowed the import line
    // from "notes and images" to notes, because no import path handles an image.
    // Add a line back when the thing ships, not when it is planned.
    // 2026-10-24: "No ads" added, because AdSlotBody draws nothing for a Pro
    // account (G4). It is the one line here that Pro actually gates today.
    adds: [
      "No ads",
      "Mechanism practice, marked as you draw it",
      "Importing your own notes",
    ],
  },
  {
    id: "pass",
    buys: "semester_pass",
    icon: <Ticket />,
    name: "Semester pass",
    description: "Everything in Pro for 6 months, paid once. Your account stays after that.",
    features: ["Everything in Pro"],
    adds: ["One payment that does not renew", "It ends on its own, so you never have to cancel"],
  },
];

/**
 * The single card that stands in for the paid tiers while Stripe can quote none
 * of them.
 *
 * It has no `fallbackPrice`, so it renders no price element at all rather than a
 * placeholder in the slot where a number belongs. It has no `features` either:
 * a list of ticks under a tier nobody can buy reads as a list of things you get.
 * The description is the whole claim, and the claim is that this is not for sale.
 */
const COMING: Plan = {
  id: "coming",
  icon: <Sparkles />,
  // Owner, 2026-10-07: keep Plans visible and mark the paid tiers "coming soon"
  // with honest copy. So the card names no feature and no price: it says the tier
  // is coming, that nothing is on sale, and that what is free now stays free.
  // Owner, 2026-10-23: the card is named "Pro is coming soon".
  name: "Pro is coming soon",
  description:
    "Pro is not on sale yet and has no price. Everything on the site today stays free.",
  features: [],
};

export function SubscriptionPlans({ onNavigate }: { onNavigate?: () => void }) {
  const { user, role } = useAuth();
  const staff = role === "owner" || role === "admin";
  const { prices, checkoutOpen } = usePlanPrices();
  const { pro } = useEntitlements();

  // Gates what is drawn only. The real gate is in stripe-checkout, which
  // refuses anyone but staff while PRO_CHECKOUT_OPEN is off.
  const canBuy = checkoutOpen || staff;

  // Lazy useState initialiser: read the URL once on mount. Stripe sends the
  // buyer back to #/d/subscriptions?checkout=done (or =cancelled).
  const [returned] = useState(
    () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("checkout"),
  );

  /**
   * Which card wears the "Current" badge. One badge, on the highest tier the
   * person actually holds: Pro if anything is live, Member if signed in, the
   * open site otherwise. It is not per-card state, so it cannot say two.
   */
  const current: Plan["id"] = pro ? "pro" : user ? "member" : "open";

  /**
   * A paid tier earns a column only once Stripe can quote it, and when none can,
   * one "coming" card stands in for all of them. Filtering rather than deleting
   * the entries keeps the property `documentation/STRIPE.md` relies on: a real
   * card appears the moment its price exists in Stripe, with no code change.
   */
  const sellable = PLANS.filter(
    (plan) => !plan.buys || (canBuy && prices.some((p) => p.plan === plan.buys)),
  );
  const shown = sellable.some((plan) => plan.buys) ? sellable : [...sellable, COMING];

  // The column count follows the cards, so a shorter row does not leave a hole.
  const columns = shown.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3";

  return (
    <div>
      {returned === "done" && (
        <p className="mb-3 text-sm text-slate-600 dark:text-stone-300">
          Payment received. Pro shows here once Stripe confirms it, usually within a few seconds.
        </p>
      )}
      {returned === "cancelled" && (
        <p className="mb-3 text-sm text-slate-600 dark:text-stone-300">
          Checkout cancelled. You were not charged.
        </p>
      )}
      <div className={`grid gap-3 sm:grid-cols-2 ${columns}`}>
        {shown.map((plan) => {
          const price = plan.buys ? prices.find((p) => p.plan === plan.buys) : undefined;
          return (
            <PricingCard.Card key={plan.id}>
              <PricingCard.Header>
                <PricingCard.Plan>
                  <PricingCard.PlanName>
                    {plan.icon}
                    <span>{plan.name}</span>
                  </PricingCard.PlanName>
                  {current === plan.id && <PricingCard.Badge>Current</PricingCard.Badge>}
                </PricingCard.Plan>

                {/* No price element unless there is a price to put in it. An
                    empty slot is honest; a slot holding a placeholder is not. */}
                {(price || plan.fallbackPrice) && (
                  <PricingCard.Price>
                    <PricingCard.MainPrice>
                      {price ? formatPrice(price.amount, price.currency) : plan.fallbackPrice}
                    </PricingCard.MainPrice>
                    {periodLabel(plan, price) && (
                      <PricingCard.Period>{periodLabel(plan, price)}</PricingCard.Period>
                    )}
                  </PricingCard.Price>
                )}

                <PlanAction
                  plan={plan}
                  price={price}
                  isCurrent={current === plan.id}
                  signedIn={Boolean(user)}
                  staffTest={!checkoutOpen && staff}
                  onNavigate={onNavigate}
                />
              </PricingCard.Header>

              <PricingCard.Body>
                <PricingCard.Description>{plan.description}</PricingCard.Description>

                {plan.features.length > 0 && (
                  <PricingCard.List>
                    {plan.features.map((item) => (
                      <PricingCard.ListItem key={item}>
                        <Check className="mt-0.5 size-3.5 shrink-0 text-slate-900 dark:text-stone-100" />
                        <span>{item}</span>
                      </PricingCard.ListItem>
                    ))}
                  </PricingCard.List>
                )}

                {plan.adds && (
                  <>
                    <PricingCard.Separator>Adds</PricingCard.Separator>
                    <PricingCard.List>
                      {plan.adds.map((item) => (
                        <PricingCard.ListItem key={item}>
                          <Check className="mt-0.5 size-3.5 shrink-0 text-slate-900 dark:text-stone-100" />
                          <span>{item}</span>
                        </PricingCard.ListItem>
                      ))}
                    </PricingCard.List>
                  </>
                )}
              </PricingCard.Body>
            </PricingCard.Card>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-slate-400 dark:text-stone-500">
        Everything on the open site stays free. The paid tiers are for the parts that cost
        something to run.
      </p>
    </div>
  );
}

/** "a month", "a year", or how long the pass lasts. Nothing when it is free. */
function periodLabel(plan: Plan, price: PlanPrice | undefined): string | undefined {
  if (!price) return plan.fallbackPeriod;
  if (price.interval) return `a ${price.interval}`;
  return price.lastsMonths ? `for ${price.lastsMonths} months` : undefined;
}

/**
 * A button that admits what it does.
 *
 * Member sends you to the sign-in page rather than firing a popup from inside
 * a panel. Signing in is its own act with its own address, and doing it behind
 * a dashboard overlay leaves you signed in while still looking at the panel you
 * started from.
 *
 * A paid tier with no Stripe price says so plainly, which beats a live-looking
 * button that takes a click and does nothing. A paid tier with a price and
 * nobody signed in sends them to sign in first: Stripe needs a customer to
 * attach the purchase to, and an anonymous payment is one nobody can ever be
 * given access for.
 */
function PlanAction({
  plan,
  price,
  isCurrent,
  signedIn,
  staffTest,
  onNavigate,
}: {
  plan: Plan;
  price: PlanPrice | undefined;
  isCurrent: boolean;
  signedIn: boolean;
  /** Pro is not on sale yet and this is staff, so the button is a test run. */
  staffTest: boolean;
  onNavigate?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const base =
    "mt-1 block w-full rounded-full px-3 py-2 text-center text-xs font-semibold transition-colors";
  const filled = `${base} cursor-pointer gradient-button text-white hover:brightness-110`;
  const quiet = `${base} border border-dashed border-slate-300 text-slate-400 dark:border-stone-700 dark:text-stone-500`;

  if (isCurrent) {
    return (
      <div
        className={`${base} border border-slate-200 bg-white/70 text-slate-500 dark:border-stone-700 dark:bg-stone-900/50 dark:text-stone-400`}
      >
        Your current plan
      </div>
    );
  }

  if (plan.id === "open") return <div className={quiet}>Always available</div>;

  if (plan.id === "member") {
    return (
      <a href="#/signup" onClick={onNavigate} className={filled} data-track="plans.create_account" data-cta>
        Create an account
      </a>
    );
  }

  if (!price) return <div className={quiet}>Coming soon</div>;

  if (!signedIn) {
    return (
      <a href="#/signup" onClick={onNavigate} className={filled} data-track="plans.signin_to_buy" data-cta>
        Sign in to buy
      </a>
    );
  }

  const buy = async () => {
    if (!plan.buys || busy) return;
    setBusy(true);
    setFailed(null);
    trackChoice("plan", plan.buys);
    const result = await startCheckout(plan.buys);
    if (result.ok && result.url) {
      // Stripe hosts the payment page, so this leaves the site on purpose.
      window.location.href = result.url;
      return;
    }
    setBusy(false);
    const error = result.error ?? "";
    setFailed(
      error === "not-signed-in"
        ? "Sign in first."
        : (CHECKOUT_REFUSALS[error] ?? (error || "That did not work.")),
    );
  };

  return (
    <>
      <button type="button" onClick={buy} disabled={busy} className={filled} data-track={`pro.checkout.${plan.id}`} data-cta>
        {busy ? (
          <span className="inline-flex items-center justify-center gap-1.5">
            <Loader2 className="size-3.5 animate-spin" />
            Opening Stripe
          </span>
        ) : staffTest ? (
          "Test checkout (staff only)"
        ) : (
          `Get ${plan.name}`
        )}
      </button>
      {staffTest && (
        <p className="mt-1.5 text-center text-xs text-slate-500 dark:text-stone-400">
          Stripe test mode. Card 4242 4242 4242 4242, any future date, any CVC.
        </p>
      )}
      {failed && <p className="mt-1.5 text-center text-xs text-rose-600">{failed}</p>}
    </>
  );
}

export default SubscriptionPlans;
