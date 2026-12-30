/** The picture on a "Most missed" sheet: the question's own drawing, or the reaction with the class's wrong arrow on it. */

import { useMemo } from "react";
import type { ElectronFlowArrow } from "@blueberry/chem-core";
import { createMechanismDraft } from "@blueberry/interaction";
import { layoutState } from "../render/layout/layout";
import { buildStepScene } from "../render/layout/stepScene";
import type { McqVisual } from "../beats/mcq/mcqFigures";
import { McqVisualCard } from "../beats/mcq/McqVisualCard";
import { TrainerCanvas } from "../tabs/trainer/engine/TrainerCanvas";
import { annotateScene } from "../tabs/trainer/engine/screenLayout";
import { arrangeForStage, arrowPartners } from "../tabs/trainer/engine/stageArrange";
import { canvasWords } from "../tabs/trainer/engine/canvasStops";
import type { TrainerQuestionStep } from "../tabs/trainer/engine/question";
import type { MissedWords } from "./missedWords";

/** The drawing's box, px. The canvas scales to the sheet, so these only fix its shape. */
const STAGE = { widthPx: 380, heightPx: 280 };

/** `wrong` is the arrow to draw on a reaction, or with `leftOut` the one that was not drawn. A question's picture uses neither. */
export default function MissedPicture({ picture, wrong, leftOut }: { readonly picture: NonNullable<MissedWords["picture"]>; readonly wrong: ElectronFlowArrow | null; readonly leftOut: boolean }) {
  if (picture.kind === "visual") {
    return (
      <div className="cls-missed-picture" data-kind="visual">
        <McqVisualCard visual={picture.visual} draw={false} />
        <p className="sr-only">{pictureWords(picture.visual)}</p>
      </div>
    );
  }
  return wrong === null ? null : <WrongArrow step={picture.step} wrong={wrong} leftOut={leftOut} />;
}

/** The card hides its drawing from a screen reader, so its captions are said here. Not every picture has them, and then this says that. */
function pictureWords(visual: McqVisual): string {
  const names = visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
  const known = names.filter((n) => n !== undefined);
  return known.length > 0 && known.length === names.length ? `The question shows ${known.join(" and ")}.` : "The question has a picture with no description yet.";
}

const arrowSource = (arrow: ElectronFlowArrow): string => JSON.stringify(arrow.source);

function WrongArrow({ step: entry, wrong, leftOut }: { readonly step: TrainerQuestionStep; readonly wrong: ElectronFlowArrow; readonly leftOut: boolean }) {
  const { step } = entry;
  const scene = useMemo(() => {
    const hints = arrangeForStage(step.from, step.to, entry.fromHints, entry.toHints, STAGE, arrowPartners(step.from, step.arrows));
    return buildStepScene(step, layoutState(step.from, hints.fromHints), layoutState(step.to, hints.toHints));
  }, [step, entry]);
  // An arrow from one bond into the next is short, and beside a second molecule it was too small to read. Then only the
  // molecule it is on is drawn, larger, and the caption says so.
  const near = useMemo(() => {
    const ends = wrong.sink.kind === "atom" ? null : wrong.sink.atomIds;
    const home = ends === null || step.from.members.length < 2 ? undefined : step.from.members.find((m) => m.species.bonds.some((b) => ends.includes(b.a) && ends.includes(b.b)));
    if (home === undefined || step.arrows.some((a) => arrowSource(a) === arrowSource(wrong))) return null;
    const mine = new Set(home.species.atoms.map((a) => a.id));
    return { ...scene, atoms: scene.atoms.filter((a) => mine.has(a.id)), bonds: scene.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
  }, [step, scene, wrong]);
  const drawn = near ?? scene;
  const annotations = useMemo(() => annotateScene(drawn, "from", true), [drawn]);
  const draft = useMemo(() => ({ ...createMechanismDraft(step.from), arrows: [wrong] }), [step, wrong]);
  // Where those same electrons go in the answer. Some wrong arrows start somewhere the answer never does, and then there is nothing to ring.
  const hints = useMemo(() => (leftOut ? [] : step.arrows.filter((a) => arrowSource(a) === arrowSource(wrong))), [step, wrong, leftOut]);
  // The same picture for someone who cannot see it: both arrows, then what each end is, since "carbon 2" is only our number.
  const label = useMemo(() => {
    const words = canvasWords(step, scene, undefined, entry.stereo?.from);
    const ends = [...new Set([wrong, ...hints].flatMap((a) => (a.sink.kind === "atom" ? [a.sink.atomId] : a.sink.atomIds)))];
    const right = hints.map((a) => ` The right arrow goes ${words.arrow(a)}.`).join("");
    return `The arrow they ${leftOut ? "left out" : "drew"} goes ${words.arrow(wrong)}.${right} Atoms are numbered left to right. ${ends.map((id) => `${words.atom(id)}.`).join(" ")}`;
  }, [step, scene, entry, wrong, hints, leftOut]);
  return (
    <figure className="cls-missed-picture">
      <div className="cls-missed-bench">
      <TrainerCanvas
        step={step} scene={drawn} curvedArrows dragStyle="curved" draft={draft} guide={null} targets={[]}
        annotations={annotations} toAnnotations={annotations} dispatch={() => undefined} interactive={false} winT={0} replay={null}
        reducedMotion skeletal fair stage={STAGE} stereo={entry.stereo} label={label} marks={leftOut ? null : { tone: "near", arrowIds: [wrong.id], hints }}
      />
      </div>
      <figcaption className="cls-line">{leftOut ? "This is the arrow they left out." : near !== null ? "This is the arrow they drew. Only the molecule it is on is shown." : hints.length === 0 ? "This is the arrow they drew." : "This is the arrow they drew. The dashed ring is where it goes."}</figcaption>
    </figure>
  );
}
