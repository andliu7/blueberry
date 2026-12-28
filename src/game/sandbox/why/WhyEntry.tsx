/**
 * The ways into "Why this position?" from a sandbox reaction: a button (the
 * finished screen and the player of a won attack) and a chip on the drawing
 * screen after a miss that has a place on the ring. Small on purpose: the view
 * and its data load only when one is pressed.
 */
import { lazy } from "react";
import { pressClassName } from "../../app/ui/Press";
import type { SandboxMechanism } from "../mechanismTypes";
import { WHY_STEP } from "./why.index.generated";
import "./why.css";

export const WhyPosition = lazy(() => import("./WhyPosition"));

/** Whether this reaction has the view, and, when a step is named, whether that step is the one it explains. Pure. */
export function whyFor(mechId: string, step?: number): boolean {
  const at = WHY_STEP[mechId];
  return at !== undefined && (step === undefined || step === at);
}

export function WhyButton({ mechId, step, onOpen }: { readonly mechId: string; readonly step?: number; readonly onOpen: () => void }) {
  if (!whyFor(mechId, step)) return null;
  return (
    <button type="button" className={`${pressClassName({ variant: "secondary" })} why-open`} onClick={onOpen}>
      Why this position?
    </button>
  );
}

/** The place on the ring a miss was about, from the answer sheet's headline. Null for any other miss. Pure. */
export function placeMissed(mech: SandboxMechanism, headline: string | null): string | null {
  if (headline === null) return null;
  for (const s of mech.steps) for (const m of s.mistakes ?? []) if (m.headline === headline) return m.place ?? null;
  return null;
}

/** After a miss at a wrong place, a chip that opens the view on that place. `headline` is the answer sheet's line. */
export function WhyMissChip({ mech, headline, onOpen }: { readonly mech: SandboxMechanism; readonly headline: string | null; readonly onOpen: (place: string) => void }) {
  const place = whyFor(mech.id) ? placeMissed(mech, headline) : null;
  if (place === null) return null;
  return (
    <button type="button" className={`${pressClassName({ variant: "secondary", size: "sm" })} why-miss`} aria-label={`Why not ${place}?`} onClick={() => onOpen(place)}>
      Why<span className="why-miss__more"> not {place}</span>?
    </button>
  );
}
