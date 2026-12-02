/**
 * The stereocenter walk preview, at #/app/gallery/stereo-walk (piece C).
 * Development only, lazy. Plays every sample in content/stereo/pool.ts on
 * the real question component, one at a time, with the judged result shown
 * under it. `?q=<entry id>` opens one sample; `?rm=1` plays it with reduced
 * motion.
 */
import { useState } from "react";

import { hashParam, hrefForGallery } from "../app/routes";
import { STEREO_WALK_POOLS, STEREO_WALK_SAMPLES } from "../content/stereo/pool";
import type { BeatResult } from "../beats/types";
import { StereoWalkQuestion } from "./StereoWalkQuestion";
import { stereoMolecule } from "./stereo";
import "./stereoWalk.css";

const IN_LESSON = new Set(Object.values(STEREO_WALK_POOLS).flat().map((e) => e.id));

export default function StereoWalkGallery() {
  const first = hashParam("q");
  const [at, setAt] = useState(() => Math.max(0, STEREO_WALK_SAMPLES.findIndex((e) => e.id === first)));
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<BeatResult | null>(null);
  const entry = STEREO_WALK_SAMPLES[at]!;
  const go = (i: number) => {
    setAt(i);
    setRound((r) => r + 1);
    setResult(null);
    if (typeof window !== "undefined") window.history.replaceState(null, "", `${hrefForGallery("stereo-walk")}?q=${STEREO_WALK_SAMPLES[i]!.id}`);
  };

  return (
    <div className="swg">
      <header className="swg__head">
        <h1 className="bb-h2">Stereocenter walk</h1>
        <p className="swg__sub">Preview of the question type. Pick a molecule.</p>
        <div className="swg__picks" role="tablist" aria-label="Samples">
          {STEREO_WALK_SAMPLES.map((e, i) => (
            <button key={e.id} type="button" role="tab" aria-selected={i === at} className="swg__pick" onClick={() => go(i)}>
              {stereoMolecule(e.item.question.moleculeId)?.name ?? e.id}
              <span className="swg__parts">{e.item.question.parts.join(" · ")}</span>
            </button>
          ))}
        </div>
      </header>
      <main className="swg__body">
        <StereoWalkQuestion
          key={`${entry.id}:${round}`}
          question={entry.item.question}
          explanation={entry.explanation}
          {...(hashParam("rm") === "1" ? { reducedMotion: true } : {})}
          onResult={setResult}
          onContinue={() => go((at + 1) % STEREO_WALK_SAMPLES.length)}
        />
        <p className="swg__meta">
          {entry.id}
          {IN_LESSON.has(entry.id) ? " · plays in a lesson" : ""} · judged: {result === null ? "not yet" : result.kind === "correct" ? "right first time" : "missed"}
          {" · "}
          <button type="button" className="swg__again" onClick={() => go(at)}>
            Play again
          </button>
        </p>
      </main>
    </div>
  );
}
