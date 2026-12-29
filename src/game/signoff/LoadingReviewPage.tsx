/**
 * Every loading screen, one at a time, for the owner's review (#/signoff/loading).
 * Dev only. The real ones are often gone in a blink, so here they stay and replay.
 */
import { useState } from "react";

import { TabSkeleton, type SkeletonVariant } from "@/game/app/ui/Skeleton";
import "@/game/theme.css";

const SCREENS: readonly (readonly [SkeletonVariant, string])[] = [
  ["path", "Path"],
  ["lesson", "Lesson"],
  ["quiz", "Checkpoint"],
  ["feed", "Feed"],
  ["me", "Me"],
  ["path-shop", "Shop"],
  ["glossary", "Glossary"],
  ["periodic", "Periodic table"],
  ["spectra", "Spectra"],
  ["wheel", "Reaction wheel"],
  ["admin", "Admin"],
  ["page", "Everything else"],
];

export default function LoadingReviewPage() {
  const [screen, setScreen] = useState<SkeletonVariant>("feed");
  const [turn, setTurn] = useState(0);
  return (
    <div data-game className="min-h-dvh bg-bb-background text-bb-foreground">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b-2 border-bb-border bg-bb-card px-4 py-2">
        <label className="flex items-center gap-2">
          Loading screen
          <select className="min-h-11 rounded-xl border-2 border-bb-border bg-bb-card px-2" value={screen} onChange={(event) => setScreen(event.target.value as SkeletonVariant)}>
            {SCREENS.map(([variant, name]) => (
              <option key={variant} value={variant}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="min-h-11 rounded-xl border-2 border-bb-border px-4" onClick={() => setTurn((was) => was + 1)}>
          Replay
        </button>
      </div>
      <TabSkeleton key={`${screen}-${turn}`} label="the page" variant={screen} />
    </div>
  );
}
