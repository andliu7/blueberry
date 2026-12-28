/**
 * The starting materials on a lesson row, drawn as the sandbox list draws them (RowDrawing in MechanismMode.tsx: the
 * same component at the same size and scale). Lazy, because the drawing code and the pictures are not needed to type.
 */
import { memo, useMemo } from "react";
import { SkeletalStep } from "../../cards/wheel/SkeletalStep";
import { padBox } from "../../cards/wheel/skeletalScene";
import { LESSON_THUMBS } from "./lessonThumbs.generated";
import { unpackScene } from "./lessonThumb";
import "../../cards/wheel/mechanism.css";

function LessonDrawing({ id }: { readonly id: string }) {
  const packed = LESSON_THUMBS[id];
  const scene = useMemo(() => (packed === undefined ? null : unpackScene(packed)), [packed]);
  if (scene === null) return null;
  return <SkeletalStep scene={scene} progress={0} reducedMotion box={padBox(scene.box, 1)} widthPx={148} heightPx={84} maxBondPx={24} maxFontPx={12} label="" />;
}

export default memo(LessonDrawing);
