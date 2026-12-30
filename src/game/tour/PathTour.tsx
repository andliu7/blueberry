/**
 * What the path's tour draws, on top of the app tour's card and spotlight
 * (Tour.tsx). Two things are its own: each stop scrolls its node into view, and
 * the card draws small copies of the nodes it talks about. Lazy (TourHost.tsx).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PresentArt } from "../shop/PresentArt";
import { NodeSample } from "../tabs/pathway/PathwayTab";
import { TourOffer, TourStops, type DrawnStop } from "./Tour";
import { travel } from "./travel";
import { PATH_OFFER_BODY, PATH_OFFER_TITLE, PATH_STOPS, type PathStopId } from "./pathTourModel";

/** Anything that is already asking for the student's attention: a popup, the unit list, or a lesson being unlocked. */
const BUSY = 'dialog[open], [role="dialog"][aria-modal="true"], #path-unitmenu, .path-unlock__fx';

/** The ask waits until the path is drawn and nothing is over it, then stays until it is answered. */
export function PathTourOffer(props: { readonly reducedMotion: boolean; readonly onAccept: () => void; readonly onDecline: () => void }) {
  const [clear, setClear] = useState(false);
  useEffect(() => {
    if (clear) return;
    const timer = window.setInterval(() => {
      if (document.querySelector(".path-node") !== null && document.querySelector(BUSY) === null) setClear(true);
    }, 400);
    return () => window.clearInterval(timer);
  }, [clear]);
  return clear ? <TourOffer title={PATH_OFFER_TITLE} body={PATH_OFFER_BODY} decline="Skip" {...props} /> : null;
}

function Sample({ word, children }: { readonly word?: string; readonly children: ReactNode }) {
  return (
    <span className="tour-node">
      {children}
      {word === undefined ? null : <span className="tour-node__word">{word}</span>}
    </span>
  );
}

/** Shown on every unit: the colours, and the three kinds of lesson. */
const ALWAYS: Partial<Record<PathStopId, ReactNode>> = {
  colours: (
    <>
      <Sample word="Open"><NodeSample state="open" badge="concept" /></Sample>
      <Sample word="Done"><NodeSample state="done" badge="concept" /></Sample>
      <Sample word="Try again"><NodeSample state="review" badge="concept" /></Sample>
      <Sample word="Locked"><NodeSample state="locked" badge="concept" /></Sample>
    </>
  ),
  lesson: (
    <>
      <Sample word="New topic"><NodeSample state="open" badge="video" /></Sample>
      <Sample word="Practice"><NodeSample state="open" badge="concept" /></Sample>
      <Sample word="Draw arrows"><NodeSample state="open" badge="mechanism" /></Sample>
    </>
  ),
};

/** Shown only when the unit on screen has none of these to light. */
const STAND_IN: Partial<Record<PathStopId, ReactNode>> = {
  check: <Sample><NodeSample state="open" badge="trophy" /></Sample>,
  present: <Sample><PresentArt className="tour-node__present" open={false} locked={false} /></Sample>,
  side: <Sample><NodeSample state="open" badge="concept" side /></Sample>,
  flag: <Sample><NodeSample state="open" badge="checkpoint" /></Sample>,
};

/** On a phone this short there is no room for the drawn nodes under a lit one, so the drawings do the job alone. */
const SHORT_PX = 640;
const NOTHING = ":not(*)";

/** How far to scroll to put a node just under the path's sticky unit card, so the coach card has the rest of the screen below it. */
function distanceTo(selector: string): number {
  const node = document.querySelector(selector);
  if (node === null || node.closest(".path-unitbar") !== null) return 0;
  const under = document.querySelector(".path-unitbar")?.getBoundingClientRect().bottom ?? 0;
  return node.getBoundingClientRect().top - under - 28;
}

export function PathTour({
  stop,
  reducedMotion,
  onStep,
  onSkip,
  onFinish,
}: {
  readonly stop: number;
  readonly reducedMotion: boolean;
  readonly onStep: (to: number) => void;
  readonly onSkip: () => void;
  readonly onFinish: () => void;
}) {
  // From Settings the path is still being drawn when the tour starts, so it waits for the first node.
  const [ready, setReady] = useState(() => document.querySelector(".path-node") !== null);
  useEffect(() => {
    if (ready) return;
    const timer = window.setInterval(() => {
      if (document.querySelector(".path-node") !== null) setReady(true);
    }, 100);
    return () => window.clearInterval(timer);
  }, [ready]);

  const target = PATH_STOPS[stop]?.target;
  /** The stop the page has finished scrolling to. Until it is this one, nothing is lit and the path shows as it goes by. */
  const [arrived, setArrived] = useState(-1);
  useEffect(() => {
    if (!ready || target === undefined) return;
    let halt = () => {};
    // On the next task: the path puts its own page in place as it opens, and that must not undo this.
    const timer = window.setTimeout(() => {
      halt = travel(distanceTo(target), reducedMotion, () => setArrived(stop));
    }, 0);
    return () => {
      window.clearTimeout(timer);
      halt();
    };
  }, [ready, target, stop, reducedMotion]);

  const stops = useMemo<readonly DrawnStop[]>(
    () =>
      PATH_STOPS.map((one) => {
        const art = ALWAYS[one.id] ?? (ready && document.querySelector(one.target) === null ? STAND_IN[one.id] : undefined);
        return {
          ...one,
          ...(art !== undefined && window.innerHeight < SHORT_PX ? { target: NOTHING } : {}),
          firstOnly: true,
          // Decoration: the sentence and the words under the samples carry the meaning.
          ...(art === undefined ? {} : { art: <div className="tour-nodes">{art}</div> }),
        };
      }),
    // Worked out again on each step, because the student may have been on another unit when it began.
    [ready, stop],
  );

  if (!ready) return null;
  return <TourStops stops={stops} stop={stop} moving={arrived !== stop} reducedMotion={reducedMotion} onStep={onStep} onSkip={onSkip} onFinish={onFinish} />;
}
