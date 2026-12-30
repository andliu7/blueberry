/**
 * "What do you want to do?" on a lesson's intro: Learn and Starter as switches,
 * Practice always on (owner, 25 Dec 2026: "people should be able to include the
 * starter and learn sections if they want, especially after they've already
 * completed a lesson ... maybe they earn a skip"). Who sees it, and how the
 * switches start, is plan.ts skipOffer and startingSkips.
 */
import type { PartSkips, SkipOffer } from "./plan";
import "./parts.css";

const WORDS: Readonly<Record<SkipOffer, string>> = {
  finished: "You finished this one. Go straight to Practice, or add a part back.",
  earned: "You're doing well in this unit. Turn off any part you don't need.",
};

function Tick() {
  return (
    <svg viewBox="0 0 16 16" focusable="false">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PartChoice({ offer, skips, onChange }: { readonly offer: SkipOffer; readonly skips: PartSkips; readonly onChange: (skips: PartSkips) => void }) {
  const parts = [
    { id: "learn", label: "Learn", about: "the idea" },
    { id: "starter", label: "Warm-up", about: "a quick start" },
  ] as const;
  return (
    <div className="part-choice">
      <p className="part-choice__why">{WORDS[offer]}</p>
      <div className="part-choice__row" role="group" aria-label="Parts of this lesson">
        {parts.map(({ id, label, about }) => (
          <button key={id} type="button" className="part-choice__key" aria-pressed={!skips[id]} onClick={() => onChange({ ...skips, [id]: !skips[id] })}>
            <span className="part-choice__box" aria-hidden>
              {skips[id] ? null : <Tick />}
            </span>
            <span>
              {label}
              <small>{about}</small>
            </span>
          </button>
        ))}
        <span className="part-choice__key part-choice__key--fixed">
          <span className="part-choice__box" aria-hidden>
            <Tick />
          </span>
          <span>
            Practice
            <small>always on</small>
          </span>
        </span>
      </div>
    </div>
  );
}
