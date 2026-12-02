/**
 * The paywall TEST PREVIEW: five screens on one frame, each a hash step
 * (#/app/pro/offer, plans, checkout, done, cancelled).
 *
 * It moves no money and grants nothing. It writes no entitlement, sets no Pro
 * mark anywhere and hides no ads. The picked plan lives in React state, so a
 * reload replays it. Design: documentation/designs/onboarding-paywall-test.md,
 * sections 4, 5, 7 and 12.4.
 *
 * It renders only on a dev server opened on this machine. The gate is
 * app/previewGate.ts plus the `import.meta.env.DEV` written at each import
 * site, and test/paywallPreviewGate.test.ts pins both.
 *
 * The screens never talk to billing. They take one BillingPort (testBilling.ts
 * explains the seam for the real Stripe Edge Functions).
 */
import { useState, type ReactNode } from "react";
import { formatPrice, type PlanKey, type PlanPrice } from "@/lib/billing";
import { hrefForOnboarding, hrefForPro, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { pressClassName } from "../app/ui/Press";
import { Berry } from "../mascot/Berry";
import type { BerryBehaviour } from "../mascot/berryBehaviour";
import type { BerryMood } from "../mascot/berryMood";
import { BackIcon, CheckIcon, CloseIcon } from "../onboarding/icons";
import { INITIAL_UPSELL_STATE, deviceStorage, saveUpsellState } from "../upsell/upsellRule";
import { backStep, normalizeStep, resolveStep, type ProStep } from "./flow";
import { perMonth, testBillingPort, type BillingPort } from "./testBilling";
import * as copy from "./copy";
import "../onboarding/onboarding.css";
import "./paywallPreview.css";

export interface PaywallPreviewProps {
  readonly step: string;
  readonly reducedMotion: boolean;
  /** The seam. Defaults to the test port, the only one that exists today. */
  readonly billing?: BillingPort;
}

function priceLine(price: PlanPrice): string {
  const shape = price.interval === "month" ? copy.PRICE_PER_MONTH : price.interval === "year" ? copy.PRICE_PER_YEAR : copy.PRICE_ONCE;
  return shape.replace("%price", formatPrice(price.amount, price.currency));
}

export default function PaywallPreview({ step: rawStep, reducedMotion, billing = testBillingPort }: PaywallPreviewProps) {
  const [plan, setPlan] = useState<PlanKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [ideas, setIdeas] = useState(false);
  const test = billing.mode === "test-preview";
  const picked = billing.prices.find((price) => price.plan === plan) ?? null;
  const step = resolveStep(normalizeStep(rawStep), picked !== null);

  const go = (to: ProStep) => navigate(hrefForPro(to));
  const toPath = () => navigate(hrefForTab("pathway"));
  const previous = backStep(step);
  /** The strip's second line: what is fake on this screen. */
  const note = copy.STRIP_NOTES[step];

  /** Start over: forget the pick, let the first-lesson offer fire again, open onboarding. */
  const replay = () => {
    setPlan(null);
    saveUpsellState(deviceStorage(), INITIAL_UPSELL_STATE);
    navigate(hrefForOnboarding("welcome"));
  };

  const begin = () => {
    if (plan === null || busy) return;
    setBusy(true);
    void billing
      .begin(plan)
      .then((result) => {
        if (result.ok && result.url !== undefined) navigate(result.url);
      })
      .finally(() => setBusy(false));
  };

  let body: ReactNode;
  let foot: ReactNode;

  if (step === "offer") {
    body = <Offer reducedMotion={reducedMotion} />;
    foot = (
      <>
        <Primary label={copy.OFFER_GO} onPress={() => go("plans")} />
        <Quiet label={copy.NOT_NOW} onPress={toPath} />
      </>
    );
  } else if (step === "plans") {
    body = (
      <Plans reducedMotion={reducedMotion} prices={billing.prices} picked={plan} onPick={setPlan} />
    );
    foot = (
      <>
        <Primary label={copy.PLANS_GO} disabled={plan === null || busy} onPress={begin} />
        <Quiet label={copy.NOT_NOW} onPress={toPath} />
      </>
    );
  } else if (step === "checkout" && picked !== null) {
    body = <Checkout price={picked} />;
    foot = (
      <>
        <Primary label={copy.CHECKOUT_PAY} onPress={() => go("done")} />
        <Primary label={copy.CHECKOUT_BACK_OUT} variant="secondary" onPress={() => go("cancelled")} />
      </>
    );
  } else if (step === "done") {
    body = (
      <Moment reducedMotion={reducedMotion} mood="proud" behaviour="bounce" chain={["bounce"]} heading={copy.DONE_HEADING} burst />
    );
    foot = <Primary label={copy.TO_PATH} onPress={toPath} />;
  } else {
    body = (
      <Moment reducedMotion={reducedMotion} mood="focused" behaviour="idle" heading={copy.CANCELLED_HEADING}>
        <p className="pw-lede">{copy.CANCELLED_LINE}</p>
      </Moment>
    );
    foot = (
      <>
        <Primary label={copy.TO_PATH} onPress={toPath} />
        <Quiet label={copy.CANCELLED_AGAIN} onPress={() => go("plans")} />
      </>
    );
  }

  return (
    <div className="ob pw" data-step={step}>
      {test ? (
        <div className="pw-strip" data-bb-paywall-test-preview="" role="note">
          <div className="pw-strip__row">
            <span className="pw-strip__dot" aria-hidden />
            <span className="pw-strip__text">{copy.STRIP}</span>
            <button type="button" className="pw-strip__replay" onClick={replay}>
              {copy.STRIP_REPLAY}
            </button>
          </div>
          {note === undefined ? null : <p className="pw-strip__note">{note}</p>}
          {step === "offer" ? (
            <>
              <button
                type="button"
                className="pw-strip__more"
                aria-expanded={ideas}
                aria-controls="pw-ideas"
                onClick={() => setIdeas((was) => !was)}
              >
                {ideas ? copy.CANDIDATE_HIDE : copy.CANDIDATE_SHOW}
              </button>
              {ideas ? (
                <ul id="pw-ideas" className="pw-ideas">
                  {copy.CANDIDATE_ROWS.map((row) => (
                    <li key={row} className="pw-idea">
                      <span className="pw-idea__top">
                        <span className="pw-idea__label">{row}</span>
                        <span className="pw-tag">{copy.CANDIDATE_TAG}</span>
                      </span>
                      <span className="pw-idea__needs">{copy.CANDIDATE_NEEDS}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      <div className="pw-head">
        {previous === null ? (
          <span className="pw-head__gap" />
        ) : (
          <button type="button" className="pw-icon" aria-label={copy.BACK} onClick={() => go(previous)}>
            <BackIcon width={22} height={22} />
          </button>
        )}
        <span className="pw-head__mark">{copy.COLUMN_PRO}</span>
        <button type="button" className="pw-icon" aria-label={copy.CLOSE} onClick={toPath}>
          <CloseIcon width={22} height={22} />
        </button>
      </div>
      <div className="ob__body pw-body" key={step}>
        {body}
      </div>
      <div className="ob__foot pw-foot">{foot}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ parts */

function Primary({
  label,
  onPress,
  disabled = false,
  variant = "primary",
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly variant?: "primary" | "secondary";
}) {
  return (
    <button
      type="button"
      className={`${pressClassName({ variant, size: "lg", block: true })} ob-cta`}
      data-shape="rect"
      data-stacking=""
      disabled={disabled}
      onClick={onPress}
    >
      {label}
    </button>
  );
}

/** "Pro is on. The ads are gone." as two lines, one per sentence. */
function sentences(line: string): readonly string[] {
  return line.match(/[^.?!]+[.?!]+/g)?.map((part) => part.trim()) ?? [line];
}

function Quiet({ label, onPress }: { readonly label: string; readonly onPress: () => void }) {
  return (
    <button type="button" className="ob-quiet" onClick={onPress}>
      {label}
    </button>
  );
}

/** Bloom large and centred over one heading. The shape of offer, done and cancelled. */
function Moment({
  reducedMotion,
  mood,
  behaviour,
  chain,
  bubble,
  heading,
  burst = false,
  children,
}: {
  readonly reducedMotion: boolean;
  readonly mood: BerryMood;
  readonly behaviour: BerryBehaviour;
  readonly chain?: readonly BerryBehaviour[];
  readonly bubble?: string;
  readonly heading: string;
  /** The lone-pair dots that pop outward once. Done only. */
  readonly burst?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <div className="pw-moment">
      {bubble === undefined ? null : <p className="ob-bubble pw-moment__bubble">{bubble}</p>}
      <div className="pw-moment__stage">
        <span className="pw-moment__ground" aria-hidden />
        {burst ? (
          <span className="pw-burst" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <span key={n} className="pw-burst__pair" data-n={n}>
                <i />
                <i />
              </span>
            ))}
          </span>
        ) : null}
        <Berry
          className="pw-moment__berry"
          mood={mood}
          behaviour={behaviour}
          {...(chain === undefined ? {} : { chain })}
          reducedMotion={reducedMotion}
          sizePx={148}
        />
      </div>
      <h1 className="pw-title">
        {sentences(heading).map((sentence) => (
          <span key={sentence}>{sentence} </span>
        ))}
      </h1>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ offer */

/** What Pro adds, said once, then the whole list side by side. */
function Offer({ reducedMotion }: { readonly reducedMotion: boolean }) {
  return (
    <>
      <div className="ob-ask">
        <Berry className="ob-ask__berry" behaviour="idle" mood="happy" reducedMotion={reducedMotion} sizePx={57} />
        <p className="ob-bubble">{copy.OFFER_BUBBLE}</p>
      </div>
      <div className="pw-pitch">
        <h1 className="pw-title pw-title--left">{copy.OFFER_HEADING}</h1>
        <p className="pw-lede pw-lede--left">{copy.OFFER_LINE}</p>
      </div>
      <section className="pw-card pw-compare" aria-label={copy.COMPARE_LABEL}>
        <table className="pw-table">
          <thead>
            <tr>
              <td />
              <th scope="col">{copy.COLUMN_FREE}</th>
              <th scope="col" className="pw-table__pro">
                {copy.COLUMN_PRO}
              </th>
            </tr>
          </thead>
          <tbody>
            {copy.VALUE_ROWS.map((row) => (
              <tr key={row.label} data-pro-only={row.pro && !row.free ? "true" : "false"}>
                <th scope="row">{row.label}</th>
                <td>
                  <Mark on={row.free} />
                </td>
                <td className="pw-table__pro">
                  <Mark on={row.pro} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Mark({ on }: { readonly on: boolean }) {
  return on ? (
    <span className="pw-mark" data-on="true" role="img" aria-label={copy.INCLUDED}>
      <CheckIcon width={16} height={16} />
    </span>
  ) : (
    <span className="pw-mark" data-on="false" role="img" aria-label={copy.NOT_INCLUDED} />
  );
}

/* ------------------------------------------------------------------ plans */

function Plans({
  reducedMotion,
  prices,
  picked,
  onPick,
}: {
  readonly reducedMotion: boolean;
  readonly prices: readonly PlanPrice[];
  readonly picked: PlanKey | null;
  readonly onPick: (plan: PlanKey) => void;
}) {
  // The plan that costs least per month, worked out from the price list. No tie, no badge.
  const rates = prices.map((price) => perMonth(price));
  const lowest = Math.min(...rates);
  const lowestPlan = rates.filter((rate) => rate === lowest).length === 1 ? prices[rates.indexOf(lowest)]?.plan : undefined;
  return (
    <>
      <div className="ob-ask">
        <Berry className="ob-ask__berry" behaviour="idle" mood="curious" reducedMotion={reducedMotion} sizePx={57} />
        <p className="ob-bubble">{copy.PLANS_BUBBLE}</p>
      </div>
      {prices.length === 0 ? (
        <p className="pw-lede">{copy.PLANS_EMPTY}</p>
      ) : (
        <ul className="ob-options pw-plans">
          {prices.map((price) => (
            <li key={price.plan}>
              <button
                type="button"
                className="ob-chip pw-plan"
                aria-pressed={picked === price.plan}
                data-stacking=""
                onClick={() => onPick(price.plan)}
              >
                <span className="pw-plan__radio" aria-hidden>
                  {picked === price.plan ? <CheckIcon width={16} height={16} /> : null}
                </span>
                <span className="pw-plan__text">
                  <span className="pw-plan__name">
                    {price.label}
                    {price.plan === lowestPlan ? <span className="pw-badge">{copy.PLANS_LOWEST}</span> : null}
                  </span>
                  {copy.PLAN_LINES[price.plan].map((line) => (
                    <span key={line} className="pw-plan__line">
                      {line}
                    </span>
                  ))}
                  {perMonth(price) === price.amount ? null : (
                    <span className="pw-plan__rate">
                      {copy.PRICE_WORKS_OUT.replace("%price", formatPrice(perMonth(price), price.currency))}
                    </span>
                  )}
                </span>
                <span className="pw-plan__price">
                  <span className="pw-plan__amount">{priceLine(price)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* --------------------------------------------------------------- checkout */

function Checkout({ price }: { readonly price: PlanPrice }) {
  return (
    <div className="pw-checkout">
      <h1 className="pw-title pw-title--left">{copy.CHECKOUT_HEADING}</h1>
      <section className="pw-card pw-receipt" aria-label={copy.CHECKOUT_SUMMARY}>
        <p className="pw-receipt__kicker">{copy.CHECKOUT_SUMMARY}</p>
        <div className="pw-receipt__row">
          <span className="pw-receipt__name">{price.label}</span>
          <span className="pw-plan__amount">{priceLine(price)}</span>
        </div>
        {copy.PLAN_LINES[price.plan].map((line) => (
          <p key={line} className="pw-plan__line">
            {line}
          </p>
        ))}
        <div className="pw-receipt__row pw-receipt__due">
          <span>{copy.CHECKOUT_DUE}</span>
          <span className="pw-plan__amount">{formatPrice(price.amount, price.currency)}</span>
        </div>
      </section>
    </div>
  );
}
