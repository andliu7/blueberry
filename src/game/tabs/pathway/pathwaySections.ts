/**
 * A UNIT READ AS CHAPTERS. Pure: no React, no DOM.
 *
 * Owner, 2026-10-17: "I want more distinct checkpoints inside of each unit bc
 * the unit is quite long looking ... there is a visual break so it doesn't
 * feel like it's continuing forever. treasure boxes should be treasure boxes."
 *
 * So the road is cut into SECTIONS. A section is a short run of lessons that
 * ends on a checkpoint (a stage quiz, or a review stop from
 * reviewCheckpoints.ts). Clearing that checkpoint earns the section's
 * treasure chest, and a divider with the next section's number and name
 * follows. A unit with no checkpoints of its own is cut by topic after the
 * lessons SECTION_ENDS names, or, with none named, every CHUNK lessons. Such a
 * section has no checkpoint, so its chest is its test-out's (testOuts.ts).
 */

/** One stop on the road, as the section split needs to see it. */
export interface SectionStop<T> {
  readonly id: string;
  readonly title: string;
  /** A stage quiz or a review stop: it ends a section. */
  readonly checkpoint: boolean;
  readonly item: T;
}

export interface PathSection<T> {
  /** 1-based, for "Section 2". */
  readonly number: number;
  readonly title: string;
  readonly stops: readonly SectionStop<T>[];
  /** The checkpoint that ends this section, or null. */
  readonly checkpoint: SectionStop<T> | null;
  /** The chest the checkpoint earns, or null when nothing ends the section. */
  readonly chestId: string | null;
}

/** Lessons per section in a unit with no checkpoints of its own. */
export const CHUNK = 5;

/**
 * Section names for Unit 1, keyed by the checkpoint that ends the section.
 * Authored here rather than in demo/pathwayMap.ts, which three other lanes
 * share; they are the chapter titles a student reads, not content.
 */
export const SECTION_TITLES: Readonly<Record<string, string>> = Object.freeze({
  "u1-quiz-a": "Resonance and stability",
  "u1-quiz-b": "Adding HX and X₂ to dienes",
  "u1-review-d": "Meet the Diels-Alder",
  "u1-quiz-d": "Diels-Alder products",
  // Unit 6's three stage quizzes (UNIT-6-PLAN, 30 Nov 2026): the plan's section names.
  "u6-quiz-a": "Formula, bonds and carbons",
  "u6-quiz-b": "Reading a proton spectrum",
  "u6-quiz-c": "Structure determination",
  // Unit 4's three section quizzes (UNIT-4-PLAN, 30 Nov 2026): the guide's stage titles.
  "u4-quiz-a": "Addition, then elimination",
  "u4-quiz-b": "Benzyne, and choosing the route",
  "u4-quiz-c": "Predict, plan, push arrows",
  // Unit 2's three stage quizzes (UNIT-2-PLAN, 30 Nov 2026): the plan's stage names.
  "u2-quiz-a": "Steady charges and which side wins",
  "u2-quiz-b": "Rings that share electrons",
  "u2-quiz-c": "What a group does, then its name",
  // Unit 3's four stage quizzes (UNIT-3-PLAN, 30 Nov 2026): the plan's stage topics.
  "u3-quiz-a": "Why the ring attacks, and where",
  "u3-quiz-b": "Making the electrophile",
  "u3-quiz-c": "Changing a group once it is on",
  "u3-quiz-d": "Order of operations",
  // Unit 7's four section quizzes (UNIT-7-PLAN, 30 Nov 2026): the plan's section names.
  "u7-quiz-a": "Grignards, hydrides and faces",
  "u7-quiz-b": "Hydrates and acetals",
  "u7-quiz-c": "Imines, enamines and CH₂",
  "u7-quiz-d": "Wittig, enones and routes",
  // Unit 9's five section quizzes (UNIT-9-PLAN, 30 Nov 2026): the plan's section names.
  "u9-quiz-a": "Enols and enolates",
  "u9-quiz-b": "Halogens and alkyl groups",
  "u9-quiz-c": "The aldol",
  "u9-quiz-d": "The Claisen, and will it go?",
  "u9-quiz-e": "Conjugate addition and annulation",
  // Unit 5's four section quizzes (UNIT-5-PLAN, 30 Nov 2026): the plan's section names.
  "u5-quiz-a": "Making OH leave",
  "u5-quiz-b": "Oxidise, alkylate, mask",
  "u5-quiz-c": "Ethers and the epoxide",
  "u5-quiz-d": "Opening epoxides, making diols",
  // Unit 8's five section quizzes (UNIT-8-PLAN, 1 Dec 2026): the plan's section names.
  "u8-quiz-a": "The acid and the ladder",
  "u8-quiz-b": "Up the ladder and down",
  "u8-quiz-c": "Esters by equilibrium",
  "u8-quiz-d": "Amides, nitriles and CO₂",
  "u8-quiz-e": "Reductions, organometallics and routes",
  // Unit 13's three section quizzes (UNIT-13-PLAN, 1 Dec 2026): the plan's stage names.
  "u13-quiz-a": "The open chain",
  "u13-quiz-b": "The ring is a hemiacetal",
  "u13-quiz-c": "Reactions on the chain",
  // Unit 10's four section quizzes (UNIT-10-PLAN, 1 Dec 2026): the plan's section names.
  "u10-quiz-a": "The nitrogen lone pair",
  "u10-quiz-b": "Making amines",
  "u10-quiz-c": "Aniline and the diazonium salt",
  "u10-quiz-d": "The diazonium toolkit, and planning",
});

/**
 * Owner decision, 20 Oct: units with no checkpoints of their own are cut by
 * topic into sections of 3 to 5 lessons, and each section ends on its
 * test-out chest (testOuts.ts). Keyed by the LAST main-line lesson of each
 * section; the value is that section's title.
 */
export const SECTION_ENDS: Readonly<Record<string, string>> = Object.freeze({
  // Unit 2 is cut by its three stage quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 6 became a lesson unit on 30 Nov 2026 (UNIT-6-PLAN). Its stage
  // quizzes cut its sections now, so it has no row here (SECTION_TITLES).
  // Unit 3 is cut by its four stage quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 4 is cut by its three quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 5 is cut by its four section quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 7 is cut by its four section quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 8 is cut by its five section quizzes since 1 Dec 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 9 is cut by its five section quizzes since 30 Nov 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 13 is cut by its three section quizzes since 1 Dec 2026 (SECTION_TITLES above), so it has no rows here.
  // Unit 10 is cut by its four section quizzes since 1 Dec 2026 (SECTION_TITLES above), so it has no rows here.
  "u11-phenoxide": "Phenol acidity and phenoxide",
  "u14-orthogonal": "Protecting amino acids",
});

/** The chest a checkpoint earns. Journalled under this id when opened. */
export function chestIdFor(checkpointId: string): string {
  return `${checkpointId}-chest`;
}

/** A checkpoint's own title with the word "checkpoint" or "check" taken off the end. */
function nameFrom(title: string): string {
  return title.replace(/\s+(concept check|checkpoint|check|review)$/i, "").trim();
}

function sectionOf<T>(number: number, stops: readonly SectionStop<T>[]): PathSection<T> {
  const last = stops[stops.length - 1];
  const checkpoint = last !== undefined && last.checkpoint ? last : null;
  const title = checkpoint === null ? (SECTION_ENDS[last?.id ?? ""] ?? `Part ${number}`) : (SECTION_TITLES[checkpoint.id] ?? nameFrom(checkpoint.title));
  return { number, title, stops, checkpoint, chestId: checkpoint === null ? null : chestIdFor(checkpoint.id) };
}

export function splitSections<T>(stops: readonly SectionStop<T>[]): readonly PathSection<T>[] {
  const groups: SectionStop<T>[][] = [];
  const cutBy = stops.some((stop) => stop.checkpoint)
    ? (stop: SectionStop<T>) => stop.checkpoint
    : stops.some((stop) => SECTION_ENDS[stop.id] !== undefined)
      ? (stop: SectionStop<T>) => SECTION_ENDS[stop.id] !== undefined
      : null;
  if (cutBy !== null) {
    // Cut after every checkpoint, or in a unit with none, after every lesson
    // SECTION_ENDS names. Lessons after the last cut are their own section.
    let open: SectionStop<T>[] = [];
    for (const stop of stops) {
      open.push(stop);
      if (cutBy(stop)) {
        groups.push(open);
        open = [];
      }
    }
    if (open.length > 0) groups.push(open);
  } else {
    // No checkpoints: as few sections of at most CHUNK as will hold the road,
    // with the lessons shared out evenly so no section is a stub (12 is 4, 4, 4).
    const count = Math.ceil(stops.length / CHUNK);
    let from = 0;
    for (let at = 0; at < count; at += 1) {
      const size = Math.ceil((stops.length - from) / (count - at));
      groups.push(stops.slice(from, from + size));
      from += size;
    }
  }
  return groups.map((group, at) => sectionOf(at + 1, group));
}
