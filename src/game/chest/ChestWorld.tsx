/**
 * The place a reward opens in: a sky, far hills and a ground plane that recedes
 * to them, in each look's own colours (chestOpening.css). No state, no motion.
 *
 * Its own file so the present opening (ChestOpening.tsx) can stand on it
 * without pulling in the painted chest (ChestModel.tsx and its generated paint).
 */
import { memo } from "react";

/** The world: the sky, far hills and a ground plane that recedes to them. No state, no motion. */
export const ChestWorld = memo(function ChestWorld() {
  return (
    <span className="chest-world" aria-hidden>
      <svg className="chest-world__hills" viewBox="0 0 1000 200" preserveAspectRatio="none">
        <path className="chest-world__hill-far" d="M0 200V110C120 60 230 54 360 92C470 124 560 60 690 52C820 44 910 86 1000 70V200Z" />
        <path className="chest-world__hill-near" d="M0 200V150C150 112 300 118 470 150C640 182 820 118 1000 132V200Z" />
      </svg>
      <span className="chest-world__ground">
        <span className="chest-world__plane" />
        <span className="chest-world__vignette" />
      </span>
    </span>
  );
});
