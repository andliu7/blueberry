/**
 * The drawn half of an MCQ beat: the picture that sits between the stem and
 * the options, per owner ruling 1 of 2026-09-04.
 *
 * THREE SHAPES, ONE CARD. A scheme is handed straight to `SchemeCard`, which
 * already draws exactly the composition `blueberry_r9-lesson-reaction` locks:
 * near-white paper, species with captions under them, the arrow carrying its
 * conditions. The other two shapes are the same paper with the arrow taken
 * out, so they reuse that card's own class names rather than growing a second
 * stylesheet that would drift from it. `scheme.css` is imported here for the
 * same reason it is imported there: a component that uses the classes owns
 * the import, so the styles cannot go missing on a route that renders this
 * without rendering a scheme.
 *
 * ARIA. The card is `aria-hidden`, matching SchemeCard and the placement
 * tiles: every caption drawn here also appears in the beat's own prompt or
 * brief, and reading the picture aloud would say the question twice. On a
 * question's own card the whiteboard entry adds two real buttons, so there the
 * drawing alone is hidden and the buttons are not (WhiteboardEntry.tsx).
 */

import { fitBox, formulaRuns, sharedFitBoxes, type FigureBox } from "../../onboarding/figures";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { SchemeCard } from "../../lesson/SchemeCard";
import { SpectraCard } from "./SpectraCard";
import { DrawableCard } from "../whiteboard/WhiteboardEntry";
import type { McqVisual, NamedFigure } from "./mcqFigures";
import "../../lesson/scheme.css";

/*
 * `name` is typed as `string | undefined` rather than as an optional property
 * because the app runs with exactOptionalPropertyTypes: reading an optional
 * field off a union member and passing it on is passing `string | undefined`,
 * and a prop declared optional will not accept that. Boring and explicit.
 */
/**
 * A caption may carry the figure labels' formula marks ("OCH_3", "ψ_2"): draw
 * them as a real subscript or superscript instead of a literal underscore.
 */
export function captionRuns(name: string) {
  return formulaRuns(name).map((run, index) =>
    run.level === 1 ? <sub key={index}>{run.text}</sub> : run.level === 2 ? <sup key={index}>{run.text}</sup> : run.text,
  );
}

/*
 * The question drawing is fitted to its own ink (figures.ts fitBox, audit 23
 * Oct, section 5 #7), so a small molecule is drawn large in the same card.
 */
function Species({ figure, name, box }: { readonly figure: NamedFigure["figure"]; readonly name: string | undefined; readonly box: FigureBox }) {
  return (
    <div className="scheme__species">
      <StructureFigure figure={figure} className="scheme__figure" box={box} />
      {name === undefined ? null : <span className="scheme__caption">{captionRuns(name)}</span>}
    </div>
  );
}

/**
 * `draw` and `drawKey` are for the whiteboard (../whiteboard/WhiteboardEntry.tsx,
 * owner 13 Dec 2026): a question's molecule opens into a board to draw on.
 * Leave both out and the card decides for itself: it offers the board only when
 * it sits directly above a question's answer options, and keeps the drawing
 * against this question's own picture. `draw` forces it on or off; `drawKey`
 * (a beat id) names the question the saved drawing belongs to. A reaction
 * scheme gets the board only when `draw` is passed as true.
 */
export function McqVisualCard({ visual, draw, drawKey }: { readonly visual: McqVisual; readonly draw?: boolean | undefined; readonly drawKey?: string | undefined }) {
  if (visual.kind === "scheme") {
    const scheme = <SchemeCard scheme={visual.scheme} />;
    if (draw !== true) return scheme;
    return (
      <DrawableCard className="wb-wrap" drawKey={drawKey ?? visual} draw figure={scheme}>
        {scheme}
      </DrawableCard>
    );
  }
  // Drawn spectra or a worked example's steps (Unit 6, 5 Dec 2026): SpectraCard draws them.
  if (visual.spectra !== undefined || visual.steps !== undefined) {
    const figures = visual.kind === "pair" ? { a: visual.a, b: visual.b } : { a: { figure: visual.figure, ...(visual.name === undefined ? {} : { name: visual.name }) } };
    return <SpectraCard spectra={visual.spectra} steps={visual.steps} figures={figures} />;
  }
  // `large` picks the big figure (scheme.css .scheme--large); every other visual keeps the thumbnail.
  const box = visual.large === true ? "scheme scheme--large" : "scheme";
  // One scale for both halves of a pair, so a bond is the same length in each contributor.
  const [boxA, boxB] = visual.kind === "pair" ? sharedFitBoxes([visual.a.figure, visual.b.figure]) : [];
  const species =
    visual.kind === "pair" ? (
      <>
        <Species figure={visual.a.figure} name={visual.a.name} box={boxA ?? fitBox(visual.a.figure)} />
        <Species figure={visual.b.figure} name={visual.b.name} box={boxB ?? fitBox(visual.b.figure)} />
      </>
    ) : (
      <Species figure={visual.figure} name={visual.name} box={fitBox(visual.figure)} />
    );
  // The same paper and drawing again, at the same size, for the top of the whiteboard (which pins it
  // exactly where this card sits on the question).
  const figure = (
    <div className={box} aria-hidden>
      {species}
    </div>
  );
  return (
    <DrawableCard className={box} drawKey={drawKey ?? visual} draw={draw} figure={figure}>
      {species}
    </DrawableCard>
  );
}
