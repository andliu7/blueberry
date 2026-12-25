/** A tier's name on its colour: "Rare". The name is always written, so the colour is never the only sign. */
import { TIER_NAME, type TierId } from "./presentTiers";
import "./tierTag.css";

export function TierTag({ tier, className = "" }: { readonly tier: TierId; readonly className?: string }) {
  return (
    <span className={`tier-tag ${className}`} data-tier={tier}>
      {TIER_NAME[tier]}
    </span>
  );
}
