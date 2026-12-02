/**
 * The onboarding welcome (section 8, row 1, with row 2's lean folded in by
 * section 13). Bloom drops in from above, lands with one squash, opens the
 * closed-eye smile carried over from the loader, and waves once as the
 * greeting pops from the shoulder. Then one lean toward the reader, and after
 * that Bloom only breathes, so the line gets read.
 *
 * This is Bloom alone, not a screen: onboarding/Frame.tsx's `Hero` mounts it in
 * Berry's place, so the welcome keeps its own layout, words and buttons, which
 * are on screen from the first frame. The greeting bubble is the next sibling
 * in `Hero`, and bloom-moments.css holds it back until `data-bubble` turns.
 *
 * AFTER THE BOOT LOADER, NO SECOND ARRIVAL. On a cold load the loader's own
 * Bloom jumps and lands on this spot, so dropping in again would be Bloom
 * arriving twice. Then this one waits for the loader to let go and starts at
 * the landing: the squash, the eyes opening, the wave. The drop from above
 * plays when the welcome is reached with no loader on screen.
 *
 * Reduced motion: Bloom and the bubble fade in where they stand.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { Berry } from "../Berry";
import type { BerryBehaviour } from "../berryBehaviour";
import type { BerryMood } from "../berryMood";
import { MOMENT_WELCOME as T, REDUCED_CROSSFADE_MS } from "../bloomMotion";
import { useMomentClock } from "./BloomMoment";
import "./bloom-moments.css";

/**
 * The welcome's timings as custom properties. `Hero` sets them on the box that
 * holds both Bloom and the bubble, because the bubble is Bloom's sibling and a
 * custom property only reaches descendants.
 */
export const WELCOME_TIMING = {
  "--bm-drop-ms": `${T.dropMs}ms`,
  "--bm-bubble-ms": `${T.bubblePopMs}ms`,
  "--bm-fade-ms": `${REDUCED_CROSSFADE_MS}ms`,
} as CSSProperties;

const BEATS = [T.landAtMs, T.eyesOpenAtMs, T.waveAtMs, T.bubbleAtMs, T.leanAtMs];

/**
 * Whether the boot loader was up when this mounted, and whether it has let go.
 * index.html fires "blueberry:boot-gone" (the same signal resume/ResumePrompt.tsx waits on).
 */
function useBoot(): { readonly carried: boolean; readonly gone: boolean } {
  const [carried] = useState(() => typeof document !== "undefined" && document.documentElement.hasAttribute("data-boot"));
  const [gone, setGone] = useState(!carried);
  useEffect(() => {
    if (gone) return;
    const done = () => setGone(true);
    window.addEventListener("blueberry:boot-gone", done);
    if (!document.documentElement.hasAttribute("data-boot")) done();
    return () => window.removeEventListener("blueberry:boot-gone", done);
  }, [gone]);
  return { carried, gone };
}

export interface WelcomeBloomProps {
  /** The face Bloom opens into once landed. */
  readonly mood: BerryMood;
  readonly reducedMotion: boolean;
  readonly sizePx: number;
  readonly className?: string;
}

export function WelcomeBloom(props: WelcomeBloomProps) {
  const { carried, gone } = useBoot();
  // Under the loader: Bloom stands in place with the loader's closed-eye smile, and the bubble waits.
  if (!gone) {
    return (
      <div className={`bm-welcome ${props.className ?? ""}`} data-bloom-moment="welcome" data-play="0" data-bubble="0">
        <Berry mood="proud" behaviour="idle" reducedMotion={props.reducedMotion} sizePx={props.sizePx} />
      </div>
    );
  }
  return <WelcomeBloomPlaying {...props} carried={carried} />;
}

function WelcomeBloomPlaying({ mood, reducedMotion, sizePx, className = "", carried }: WelcomeBloomProps & { readonly carried: boolean }) {
  // Carried in by the loader: the moment starts at the landing, so every beat moves up by the drop.
  const skip = carried ? T.landAtMs : 0;
  const clock = useMomentClock(BEATS.map((t) => t - skip), T.settledMs - skip, reducedMotion);
  const at = (ms: number) => clock.at(ms - skip);
  let behaviour: BerryBehaviour = "idle";
  let key = 0;
  if (!clock.settled) {
    if (at(T.leanAtMs)) [behaviour, key] = ["leanIn", 3];
    else if (at(T.waveAtMs)) [behaviour, key] = ["wave", 2];
    else if (at(T.landAtMs)) [behaviour, key] = ["squash", 1];
  }
  return (
    <div
      className={`bm-welcome ${className}`}
      data-bloom-moment="welcome"
      data-play={reducedMotion ? "0" : "1"}
      data-drop={carried ? "0" : "1"}
      data-rm={reducedMotion ? "1" : undefined}
      data-bubble={at(T.bubbleAtMs) ? "1" : "0"}
    >
      <Berry
        mood={at(T.eyesOpenAtMs) ? mood : "proud"}
        behaviour={behaviour}
        behaviourKey={key}
        reducedMotion={reducedMotion}
        sizePx={sizePx}
      />
    </div>
  );
}
