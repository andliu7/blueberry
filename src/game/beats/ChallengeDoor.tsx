/**
 * THE DOOR IN FRONT OF A CHALLENGE RUN. Normally nobody sees it: the key on
 * the path pays, and the run starts. It stands in the way in two cases: the
 * lesson is not finished, so it has no Challenge yet, or the entry that was
 * paid for is already used up (the page was reloaded after a miss). Then the
 * next run is started here, with its price on the key, as anywhere else.
 */
import { useState, type ReactNode } from "react";
import { chargeCostFor } from "@blueberry/economy";
import { progress } from "../app/progress";
import { useProgress } from "../app/hooks";
import { ChargeMark } from "../app/ui/HudIcons";
import { ChargeGate } from "../charge/ChargeGate";
import type { ChargeGateNode } from "../charge/chargeGateModel";
import { challengeCharge } from "../charge/challengeCharge";
import { lessonFinished, openChallengeEntry, spendChallengeEntry } from "../charge/challengeEntry";
import { enterLesson } from "../charge/enterLesson";
import { pathwayNode } from "../demo/pathwayMap";
import { Berry } from "../mascot/Berry";
import { browserStorage } from "../resume/lessonSave";
import { ChipPress } from "./ChipPress";
import "./challenge-end.css";

export interface ChallengeDoorProps {
  readonly node: string;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  /** The run. `onOver` is called at its first miss, or when it is won: the entry is used up. */
  readonly children: (onOver: () => void) => ReactNode;
}

export default function ChallengeDoor({ node, reducedMotion, onExit, children }: ChallengeDoorProps) {
  const { economy } = useProgress();
  const read = () => openChallengeEntry(progress.storedJournal(), node, browserStorage());
  // Read once: using the entry up must not take the screen away from the run that used it.
  const [entry, setEntry] = useState(read);
  const [finished] = useState(() => lessonFinished(progress.storedJournal(), node));
  const [gate, setGate] = useState<ChargeGateNode | null>(null);
  if (finished && entry !== null) return <>{children(() => spendChallengeEntry(node, entry, browserStorage()))}</>;

  const charge = challengeCharge(node);
  const price = chargeCostFor(charge.kind, economy, "challenge");
  const begin = () => setEntry(read());
  return (
    <div className="beat-runner">
      <div className="beat-runner__stage beat-runner__stage--gutter">
        <div className="flex min-h-0 w-full flex-1 flex-col" data-challenge-door={finished ? "pay" : "shut"}>
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
            <div className="challenge-end">
              <Berry mood="focused" behaviour="idle" sizePx={96} reducedMotion={reducedMotion} />
              <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">{finished ? "Start a new Challenge?" : "Not open yet"}</h2>
              <p className="text-scale-base text-bb-foreground">
                {finished ? "One miss ends it." : `Finish ${pathwayNode(node)?.title ?? "this lesson"} first. Then its Challenge opens.`}
              </p>
            </div>
          </div>
          <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
            <div className="mx-auto flex w-full max-w-[33rem] flex-col gap-2">
              {finished ? (
                <ChipPress
                  className="w-full"
                  data-cta
                  aria-label={price > 0 ? `Start. Costs ${price} energy.` : "Start"}
                  onClick={() => {
                    if (!enterLesson(charge, begin)) setGate(charge);
                  }}
                >
                  Start
                  {price > 0 ? (
                    <span className="challenge-end__price">
                      <ChargeMark className="challenge-end__bolt" />
                      {price}
                    </span>
                  ) : null}
                </ChipPress>
              ) : null}
              <ChipPress variant={finished ? "quiet" : "check"} className="w-full" onClick={onExit}>
                Back to path
              </ChipPress>
            </div>
          </div>
        </div>
      </div>
      <ChargeGate node={gate} onClose={() => setGate(null)} onStarted={begin} reducedMotion={reducedMotion} />
    </div>
  );
}
