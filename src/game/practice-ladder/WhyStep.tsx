/**
 * The why screen after every graded question in a laddered run and a revisit
 * (UI round 2 Dec 2026). The item's own explanation, shortened to three
 * sentences at most (explain.ts shortWhy). After a miss, Brilliant's move:
 * "Does that make sense?", and "Not really" opens one more, simpler
 * explanation, only when the item has one (explain.ts simplerWhy).
 *
 * It pays nothing and changes no count: the answer was judged before this
 * screen, and the caller commits it when the student moves on. Nothing
 * animates, so reduced motion needs no branch.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ChipPress } from "../beats/ChipPress";
import { promptOf } from "../beats/sayWhy";
import type { PoolEntry } from "../content/u1/types";
import { homeOf, shortWhy, simplerWhy, type SimplerSources } from "./explain";

const NO_SOURCES: SimplerSources = { reasons: {}, takeaways: {}, firstSteps: {} };
let cached: SimplerSources | null = null;
let loading: Promise<SimplerSources> | null = null;

/** Start loading the simpler-explanation text. A run calls it on mount, so a miss never waits. */
export function preloadSimpler(): Promise<SimplerSources> {
  if (cached !== null) return Promise.resolve(cached);
  loading ??= import("./simpler")
    .then((m) => (cached = m.SIMPLER_SOURCES))
    .catch(() => (cached = NO_SOURCES));
  return loading;
}

export interface WhyStepProps {
  readonly entry: PoolEntry;
  /** Was the first answer right. */
  readonly right: boolean;
  /** The lesson the item belongs to when its kind does not say (explain.ts homeOf). */
  readonly home: string;
  /** The run's header: exit and count, as on the question. */
  readonly header: ReactNode;
  readonly onContinue: () => void;
}

/** How long a miss waits for the simpler text before it settles on Continue alone. */
export const SIMPLER_WAIT_MS = 1500;

export function WhyStep({ entry, right, home, header, onContinue }: WhyStepProps) {
  // Settled once: the loaded text, or nothing if it is slower than SIMPLER_WAIT_MS. A late load is
  // ignored, so the keys never change under the student's finger.
  const [sources, setSources] = useState<SimplerSources | null>(cached);
  const [more, setMore] = useState(false);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sources !== null) return;
    let live = true;
    const settle = (to: SimplerSources) => {
      if (!live) return;
      live = false;
      setSources(to);
    };
    void preloadSimpler().then(settle);
    const timer = setTimeout(() => settle(NO_SOURCES), SIMPLER_WAIT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sources]);
  // The screen changed under the student's finger: say so to a screen reader by moving focus to it.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (more) moreRef.current?.focus({ preventScroll: true });
  }, [more]);

  const why = shortWhy(entry.explanation);
  const simpler = right || sources === null ? null : simplerWhy(entry, homeOf(entry, home), sources);
  const prompt = promptOf(entry);
  const asking = !right && simpler !== null && !more;

  return (
    <div className="beat-runner">
      {header}
      <div className="beat-runner__stage beat-runner__stage--gutter">
        <div className="ladder-why">
          {prompt.length > 0 ? <p className="ladder-why__prompt">{prompt}</p> : null}
          <section className="ladder-why__card" data-right={right ? "true" : "false"} aria-live="polite">
            <p ref={titleRef} tabIndex={-1} className="ladder-why__eyebrow">
              {right ? "Right. Here's why" : "Here's why"}
            </p>
            <p className="ladder-why__text">{why}</p>
          </section>
          {more && simpler !== null ? (
            <section ref={moreRef} tabIndex={-1} className="ladder-why__card ladder-why__card--more" aria-live="polite">
              <p className="ladder-why__eyebrow">Another way to see it</p>
              <p className="ladder-why__text">{simpler}</p>
            </section>
          ) : null}
          <div className="ladder-why__actions" aria-busy={!right && sources === null ? true : undefined}>
            {/* A miss waits at most SIMPLER_WAIT_MS for the simpler text, so Continue never turns into a question under a tap. */}
            {!right && sources === null ? null : asking ? (
              <>
                <p className="ladder-why__ask" id="ladder-why-ask">Does that make sense?</p>
                <div className="ladder-why__pair" role="group" aria-labelledby="ladder-why-ask">
                  <ChipPress onClick={onContinue}>Yes, makes sense</ChipPress>
                  <ChipPress variant="quiet" onClick={() => setMore(true)}>
                    Not really
                  </ChipPress>
                </div>
              </>
            ) : (
              <ChipPress onClick={onContinue}>Continue</ChipPress>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
