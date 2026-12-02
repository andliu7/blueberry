/**
 * The authored text a "Not really" may open (explain.ts simplerWhy), gathered
 * in one place. Its own lazy chunk: the explainer prose is kept out of the
 * runner's chunk, as beats/LessonHelp.tsx keeps it out for the same reason.
 * Read only: every line here was written by an author for that lesson or item.
 */
import { U1_EXPLAINERS, type Explainer } from "../content/u1/lessonExplainers";
import { U23_EXPLAINERS } from "../content/u23/lessonPath";
import { U1_FIRST_STEPS } from "../content/u1/workedFade";
import { SAY_WHY_STEPS } from "../content/u1/sayWhyMixups";
import { U1_POOLS } from "../content/u1";
import { U2_POOLS } from "../content/u2";
import { U3_POOLS } from "../content/u3";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { conceptCountsOf, quizLessonsOf, type SimplerSources } from "./explain";

/** The heading every explainer gives its plain takeaway card. */
export const TAKEAWAY_HEADING = "Take this with you";

function takeawaysOf(...tables: readonly Readonly<Record<string, Explainer>>[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const table of tables) {
    for (const [node, explainer] of Object.entries(table)) {
      const card = explainer.cards.find((one) => one.heading === TAKEAWAY_HEADING);
      if (card !== undefined && out[node] === undefined) out[node] = card.body;
    }
  }
  return out;
}

const TAKEAWAYS = takeawaysOf(U1_EXPLAINERS, U23_EXPLAINERS);

export const SIMPLER_SOURCES: SimplerSources = {
  reasons: SAY_WHY_STEPS,
  takeaways: TAKEAWAYS,
  firstSteps: U1_FIRST_STEPS,
  // A stage quiz lends from its own lessons only. The pools are already in the runner's chunk.
  quizLessons: quizLessonsOf(PATHWAY_UNITS),
  conceptCounts: conceptCountsOf({ ...U1_POOLS, ...U2_POOLS, ...U3_POOLS }),
};
