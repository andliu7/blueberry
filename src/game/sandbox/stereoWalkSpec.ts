/**
 * The stereocenter walk question's data shape (piece C, 30 Nov 2026).
 *
 * Kept apart from the walk's logic so a pool file can name questions without
 * importing the stereo core's 120 kB of generated data: a spec is only a
 * molecule id from stereoSet.generated.ts and which parts to ask.
 *
 * NOT a PoolItem kind. Adding a member to that union turns every unit pool
 * test's exhaustive `idOf` switch red under tsc, and those files belong to
 * the units workflow running at the same time. So a stereo entry has the same
 * fields as a PoolEntry with its own `item`, and template.ts reads them from
 * content/stereo/pool.ts beside the unit pools (lessonStereoItems).
 */

/** The parts a question asks, in this order: find the stereocenter, rank its groups, give R or S. */
export type StereoWalkPart = "find" | "rank" | "label";

export interface StereoWalkSpec {
  readonly id: string;
  /** An id in stereoSet.generated.ts (scripts/gen_stereo_set.py). */
  readonly moleculeId: string;
  /** A non-empty run of "find", "rank", "label" in that order, with no gaps. */
  readonly parts: readonly StereoWalkPart[];
  /**
   * The atom the question is about. With "find" it is the one atom asked
   * about ("Is this a stereocenter?") instead of the student's own pick.
   * Required when "find" is not asked, and then it must be a stereocenter.
   */
  readonly atom?: number;
}

export interface StereoWalkItem {
  readonly kind: "stereoWalk";
  readonly question: StereoWalkSpec;
}

/** A PoolEntry's fields, with a stereo walk as the item. */
export interface StereoPoolEntry {
  readonly id: string;
  readonly item: StereoWalkItem;
  readonly explanation: string;
  readonly conditions?: string;
  readonly provenance: string;
  readonly placeholder: true;
}
