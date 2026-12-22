/**
 * THE PRESENT at the end of a section (pathwaySections.ts). The code calls it
 * a chest, as the economy does; a student sees a present.
 *
 * Owner, 2026-10-17: "treasure boxes should be treasure boxes." So it is its
 * own drawn object rather than a lesson chip with a glyph. Since 17 Dec (board
 * card d117) that object is the gift box the owner chose for the shop, drawn
 * flat (shop/PresentArt.tsx): blue paper, a gold ribbon and bow, a lid.
 *
 * ON THE ROAD, round 3 of P1. It used to sit off to one side and both blind
 * judges read it as floating beside the route; it is a stop now, centred, and
 * the road runs through it (data-road-stop), like the bar's chest.
 *
 * THREE STATES, and the colour says which (round 3: locked was full colour,
 * so earned and unearned differed only by a small badge):
 *   locked  closed and GREY (authored colours in presentArt.css, never a
 *           filter), with a padlock badge. Pressing says what opens it.
 *   ready   the section's checkpoint is cleared. It bobs and wears an OPEN
 *           tag; pressing it pops the lid and banks the reward.
 *   open    the lid stands up over the gold. Pressing says it is opened.
 *
 * THE REWARD is its own journal event, chest_opened (progress.openChest),
 * which pays DIAMONDS_CHEST once per chest and moves no XP and no mastery.
 * Round 2 journalled it as a lesson clear, so it set off whatever rank award
 * was waiting (+135 on one profile, +10 on another) and fed the daily goal.
 * The journal is also what remembers the chest is open.
 */
import { useEffect, useRef, useState } from "react";

import { progress } from "../../app/progress";
import { pressClassName } from "../../app/ui/Press";
import { playChest } from "../../chest/chestFlow";
import { PresentArt } from "../../shop/PresentArt";

/** The section's test-out (testOuts.ts): always open, so a chest not yet earned offers it. */
export interface ChestTest {
  readonly href: string;
  readonly size: number;
}

export type ChestState = "locked" | "ready" | "open";

export function TreasureChest({
  chestId,
  state,
  checkpointTitle,
  test = null,
  reducedMotion,
}: {
  readonly chestId: string;
  readonly state: ChestState;
  /** The checkpoint that earns it, named in the locked sentence; null for a section cut by length. */
  readonly checkpointTitle: string | null;
  /** The section's test-out, offered while the present is not earned. */
  readonly test?: ChestTest | null;
  readonly reducedMotion: boolean;
}) {
  // The test-out offer under the chest, open after a press on a chest not yet earned.
  const [offering, setOffering] = useState(false);
  // What the last press said, shown in a bubble beside the chest and read out (aria-live).
  const [said, setSaid] = useState<string | null>(null);
  // The pop plays once, on the press that opened it; a chest that loads open just sits open.
  const [popping, setPopping] = useState(false);
  const claimed = useRef(false);

  useEffect(() => {
    if (said === null) return;
    const timer = window.setTimeout(() => setSaid(null), 2600);
    return () => window.clearTimeout(timer);
  }, [said]);

  const press = () => {
    if (state === "locked" && test !== null) {
      setOffering((open) => !open);
      return;
    }
    if (state === "locked") {
      setSaid(`Clear ${checkpointTitle ?? "this section"} to open this present.`);
      return;
    }
    if (state === "open") {
      // Never the amount again: a second "+15" reads as a second payout (round 4 critic).
      setSaid("You already opened this present.");
      return;
    }
    // THE OPENING (chest/ChestOpening.tsx): a full screen present, one tap, then
    // the coins fly to the counter. The economy write is `open`, run by the
    // opening on that tap, so leaving before it banks nothing.
    playChest({
      detail: checkpointTitle === null ? "From the section gift" : `From the ${checkpointTitle} gift`,
      open: () => {
        // A ref, not state: two quick taps in one frame must not bank twice.
        if (claimed.current) return { diamonds: 0 };
        claimed.current = true;
        const diamonds = progress.openChest(chestId);
        setPopping(!reducedMotion);
        return { diamonds };
      },
    });
  };

  const offered = state === "locked" && test !== null;
  const label =
    offered
      ? `Present. Test out of this section with ${test.size} questions to earn it.`
      : state === "locked"
      ? `Present, locked. Clear ${checkpointTitle ?? "this section"} to open it.`
      : state === "ready"
        ? "Present, ready. Press to open it."
        : "Present, opened.";

  return (
    <div className={`path-chest path-chest--${state}${popping ? " path-chest--pop" : ""}`}>
      {state === "ready" ? (
        <span className="path-chest__tag" aria-hidden>
          OPEN
        </span>
      ) : offered ? (
        <span className="path-chest__tag path-chest__tag--test" aria-hidden>
          TEST OUT
        </span>
      ) : null}
      {/* data-road-stop: the road runs through the present's centre (RoadLine). */}
      <button type="button" className="path-chest__button" aria-label={label} aria-expanded={offered ? offering : undefined} onClick={press} data-road-stop>
        <PresentArt className="path-chest__art" lidClassName="path-chest__lid" open={state === "open"} locked={state === "locked"} />
        {state === "locked" && !offered ? (
          <span className="path-chest__padlock" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="currentColor" />
              <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
            </svg>
          </span>
        ) : null}
      </button>
      {offered && offering ? (
        <div className="path-chest__offer" role="group" aria-label="Test out of this section">
          <p className="path-chest__offer-text">
            {`Know this section already? Pass a ${test.size} question test-out to light it up and earn this present.`}
          </p>
          <a href={test.href} className={pressClassName({ variant: "primary", size: "md", block: true })}>
            Start test-out
          </a>
          <button type="button" className={pressClassName({ variant: "ghost", size: "md", block: true })} onClick={() => setOffering(false)}>
            Not now
          </button>
        </div>
      ) : null}
      <p className="path-chest__said" aria-live="polite">
        {said === null ? null : <span className="path-chest__bubble">{said}</span>}
      </p>
    </div>
  );
}
