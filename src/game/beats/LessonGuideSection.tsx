/** One lesson's section of its unit guidebook: the same drawing and the same ideas the guide page shows (guide/UnitGuide.tsx). */
import { useEffect, useState } from "react";
import { pathwayNode } from "../demo/pathwayMap";
import { loadUnitGuide, unitGuideFor } from "../guide";
import { unitOfLesson } from "../guide/lessonGuide";
import type { UnitGuide } from "../guide/types";
import { Example, Idea, IdeaDrawing } from "../guide/UnitGuide";
import { PieceWait } from "@/game/app/ui/Skeleton";

export default function LessonGuideSection({ node }: { readonly node: string }) {
  const unit = unitOfLesson(node) ?? "";
  const [guide, setGuide] = useState<UnitGuide | null | "failed">(() => unitGuideFor(unit));
  useEffect(() => {
    if (guide !== null) return undefined;
    let live = true;
    loadUnitGuide(unit).then(
      (got) => live && setGuide(got ?? "failed"),
      () => live && setGuide("failed"),
    );
    return () => {
      live = false;
    };
  }, [guide, unit]);
  if (guide === null) return <PieceWait>Opening the guide.</PieceWait>;
  if (guide === "failed") return <p role="status">The guide did not load. Close this and try again.</p>;
  const lesson = guide.stages.flatMap((stage) => stage.lessons).find((one) => one.node === node);
  if (lesson === undefined) return null;
  const example = guide.examples[node];
  return (
    <section className="lesson-guide__section">
      <h2 className="bb-h2">{pathwayNode(node)?.title ?? "Guide"}</h2>
      {example === undefined ? null : <Example example={example} />}
      <ul className="lesson-guide__ideas">
        {lesson.ideas.map((idea) => (
          <li key={idea.text}>
            <Idea idea={idea} />
            <IdeaDrawing example={example} draw={idea.draw} />
          </li>
        ))}
      </ul>
    </section>
  );
}
