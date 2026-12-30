/**
 * HOW A CHALLENGE ENDS, for a lesson and for a practice stop alike.
 *
 * Won: the lesson is gold, said first and in gold, because gold is what the
 * student played for (owner, 28 Dec 2026). Lost: one line on what happened
 * and "Try again" with its price on the key, so another go is one tap away.
 *
 * Gold is read off the journal (tabs/pathway/gold.ts), the same place the
 * path reads it, so this screen can never promise a gold the path does not
 * draw. Loaded on demand: it reads the progress store, which the lesson
 * runner only ever imports dynamically.
 */
import { useState, type ReactNode } from "react";
import { chargeCostFor } from "@blueberry/economy";
import { progress } from "../app/progress";
import { useProgress } from "../app/hooks";
import { ChargeMark } from "../app/ui/HudIcons";
import { ChargeGate } from "../charge/ChargeGate";
import type { ChargeGateNode } from "../charge/chargeGateModel";
import { challengeCharge } from "../charge/challengeCharge";
import { enterLesson } from "../charge/enterLesson";
import { Berry } from "../mascot/Berry";
import { goldNodes } from "../tabs/pathway/gold";
import { plural } from "@/lib/helpers";
import { ChipPress } from "./ChipPress";
import { GemMark } from "./chromeIcons";
import "./challenge-end.css";

/** "This lesson is gold now", once the journal says so. `since` keeps it to gold earned on this visit. */
export function GoldNote({ node, since }: { readonly node: string; readonly since?: number }) {
  useProgress();
  const at = goldNodes(progress.storedJournal()).get(node);
  if (at === undefined || (since !== undefined && Date.parse(at) < since)) return null;
  return (
    <p className="gold-note" role="status">
      This lesson is gold now.
    </p>
  );
}

export interface ChallengeEndProps {
  readonly node: string;
  readonly passed: boolean;
  /** Questions right on the first try. */
  readonly right: number;
  /** Coins the store paid, or null while the win is still landing. */
  readonly banked: number | null;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  /** The next run is paid for: start it. */
  readonly onAgain: () => void;
  /** Held back until the end: a card offer from a miss. */
  readonly offerSlot?: ReactNode;
}

export default function ChallengeEnd({ node, passed, right, banked, reducedMotion, onExit, onAgain, offerSlot }: ChallengeEndProps) {
  const { economy } = useProgress();
  const [gate, setGate] = useState<ChargeGateNode | null>(null);
  const charge = challengeCharge(node);
  const price = chargeCostFor(charge.kind, economy, "challenge");
  const again = () => {
    if (!enterLesson(charge, onAgain)) setGate(charge);
  };
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col" data-challenge-end={passed ? "won" : "lost"}>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
        <div className={`challenge-end${passed ? " challenge-end--won" : ""}`}>
          <Berry mood={passed ? "cheer" : "focused"} behaviour={passed ? "celebrate" : "idle"} sizePx={96} reducedMotion={reducedMotion} />
          <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">{passed ? "Challenge won" : "Not this time"}</h2>
          {passed ? <GoldNote node={node} /> : null}
          <p className="text-scale-base text-bb-foreground">
            {passed
              ? right === 1
                ? "Right on the first try."
                : `All ${right} right on the first try.`
              : `${right === 0 ? "One miss ends a Challenge." : `You got ${right} right, then one miss ended it.`} Your lesson is still done.`}
          </p>
          {banked !== null && banked > 0 ? (
            <p className="lesson-banked">
              <GemMark />
              <span>+{plural(banked, "coin", "coins")}</span>
            </p>
          ) : null}
        </div>
        {offerSlot}
      </div>
      <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
        <div className="mx-auto flex w-full max-w-[33rem] flex-col gap-2">
          {passed ? null : (
            <ChipPress className="w-full" data-cta onClick={again} aria-label={price > 0 ? `Try again. Costs ${price} energy.` : "Try again"}>
              Try again
              {price > 0 ? (
                <span className="challenge-end__price">
                  <ChargeMark className="challenge-end__bolt" />
                  {price}
                </span>
              ) : null}
            </ChipPress>
          )}
          <ChipPress variant={passed ? "check" : "quiet"} className="w-full" onClick={onExit}>
            {passed ? "Continue" : "Back to path"}
          </ChipPress>
        </div>
      </div>
      <ChargeGate node={gate} onClose={() => setGate(null)} onStarted={onAgain} reducedMotion={reducedMotion} />
    </div>
  );
}
