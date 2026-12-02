/**
 * What Bloom is WEARING. The fourth axis, per docs/MASCOT.md.
 *
 * Fully orthogonal to the other three and purely cosmetic: a costume never
 * changes a mood, a behaviour or a state, and nothing reads it back. What it
 * does carry is information design rather than decoration. The costume answers
 * "what kind of surface am I on" in the corner of the eye, the way a shopfront
 * answers what a shop sells before you read the sign, so a student who tabs
 * away and comes back knows where they are before the header loads.
 *
 * Same contract as the three siblings: pure data, no react, no DOM. The surface
 * union below is deliberately its OWN vocabulary rather than an import of
 * `TabId` from `app/routes.ts` or `NodeKind` from `demo/pathwayMap.ts`. Those
 * two are shell and content concerns and both will move; a mascot that imports
 * either one becomes un-renderable in a storybook, a notification renderer or
 * the React Native shell, which is the whole reason these four files hold no
 * dependencies at all.
 */

export type BerryCostume =
  /** Goggles pushed up on the forehead and a lab coat. The default. */
  | "labcoat"
  /** Tweed bow and a pointer. Concept nodes. */
  | "tweed"
  /** Trench coat and a loupe. Spectroscopy and structure elucidation. */
  | "trench"
  /** A strap and a pack. Branch nodes, off the spine. */
  | "backpack"
  /** Stripes and a whistle. Unit quizzes, and it does not cheer mid quiz. */
  | "referee"
  /** Notification art ONLY. See NOTIFICATION_COSTUME. */
  | "nightcap"
  /** A cape. Leaderboard placement. */
  | "cape";

export const BERRY_COSTUMES: readonly BerryCostume[] = Object.freeze([
  "labcoat",
  "tweed",
  "trench",
  "backpack",
  "referee",
  "nightcap",
  "cape",
]);

/** The costume the default lands on when a surface names nothing else. */
const DEFAULT_COSTUME: BerryCostume = "labcoat";

/**
 * The evening nudge, and nothing else.
 *
 * docs/MASCOT.md: "Nightcap | Notification art only, never an in-app state",
 * and docs/ECONOMY.md's streak table spends it on exactly one thing, the
 * evening nudge with Bloom shielding a guttering flame. It is a constant here
 * rather than a row in the surface map because a map that can return it is a
 * map somebody will call from a screen. The notification renderer names it
 * directly, which is also the honest signal that it is not a surface.
 */
export const NOTIFICATION_COSTUME: BerryCostume = "nightcap";

/** Everything `costumeForSurface` is allowed to return. `nightcap` is not here. */
export const IN_APP_COSTUMES: readonly BerryCostume[] = Object.freeze(
  BERRY_COSTUMES.filter((costume) => costume !== NOTIFICATION_COSTUME),
);

/**
 * Where the berry is standing.
 *
 * Two families in one union on purpose. The first five are pathway NODE KINDS,
 * because inside a node the costume is about the work the node asks for. The
 * rest are app SURFACES, because outside a node the costume is about the tab.
 * MASCOT.md's table mixes the two the same way ("reaction nodes", "unit
 * quizzes", "leaderboard placement"), so splitting them into two functions
 * would be a tidier API describing a design that does not exist.
 */
export type BerrySurface =
  | "reactionNode"
  | "conceptNode"
  | "spectroscopyNode"
  | "branchNode"
  | "bossNode"
  | "unitQuiz"
  | "leaderboards"
  | "trainer"
  | "pathway"
  | "courses"
  | "search"
  | "periodic"
  | "chat"
  | "messages"
  | "onboarding";

export const BERRY_SURFACES: readonly BerrySurface[] = Object.freeze([
  "reactionNode",
  "conceptNode",
  "spectroscopyNode",
  "branchNode",
  "bossNode",
  "unitQuiz",
  "leaderboards",
  "trainer",
  "pathway",
  "courses",
  "search",
  "periodic",
  "chat",
  "messages",
  "onboarding",
]);

/**
 * Surface to costume. Every row that is not the default is a row MASCOT.md's
 * table names; every row that IS the default is a surface the table does not
 * name, and the table's own first line says the lab coat is what unnamed
 * surfaces get. Inventing a costume for a surface the owner did not assign one
 * to would be authoring content, not rendering it.
 *
 * Two calls worth stating rather than leaving implicit:
 *
 * `search` is the lab coat and not the trench. The loupe is the obvious read
 * for a lookup tab, and it is exactly why it is wrong here: the trench is the
 * signal for spectroscopy and structure elucidation, and a costume that means
 * two things means neither. Flagged for the owner rather than decided.
 *
 * `onboarding` is the lab coat and not the referee. The referee exists to be
 * neutral and to not cheer, which is the correct face inside a graded quiz and
 * the wrong one on the surface CLAUDE.md calls the highest leverage copy in the
 * product. A whistle on the welcome screen sells nothing.
 */
const SURFACE_COSTUME: Record<BerrySurface, BerryCostume> = {
  reactionNode: "labcoat",
  conceptNode: "tweed",
  spectroscopyNode: "trench",
  branchNode: "backpack",
  // An integration node is a long reaction node, so it keeps the reaction
  // node's clothes. The occasion is carried by the behaviour, not the outfit.
  bossNode: "labcoat",
  unitQuiz: "referee",
  leaderboards: "cape",
  trainer: "labcoat",
  pathway: "labcoat",
  // The lecture surface, so the same clothes a concept node wears.
  courses: "tweed",
  search: "labcoat",
  periodic: "labcoat",
  chat: "labcoat",
  messages: "labcoat",
  onboarding: "labcoat",
};

/** The costume for a surface. Never returns `nightcap`. */
export function costumeForSurface(surface: BerrySurface): BerryCostume {
  return SURFACE_COSTUME[surface] ?? DEFAULT_COSTUME;
}

/**
 * What `costumeForNode` needs to know about a pathway node. A structural copy
 * of the fields it reads from `PathwayNode` in demo/pathwayMap.ts, not an
 * import, for the reason the header gives: this file holds no dependencies.
 * A `PathwayNode` fits it as is; `final` is the one fact the node does not
 * carry, so the caller adds `isSectionFinal(node)` from the same module.
 */
export interface CostumeNodeFacts {
  readonly id: string;
  /** The map's `NodeKind`: "spine", "branch", "gate" or "boss". */
  readonly kind: string;
  /** The map's `NodeRole`: "video", "practice", "quiz" or "lesson". Unset on older units. */
  readonly role?: string | undefined;
  /** True for a section quiz or a unit checkpoint (`isSectionFinal`). */
  readonly final?: boolean | undefined;
}

/**
 * The spectroscopy and structure lessons, by id. An explicit list rather than
 * a unit prefix or a title search, for the reason berryTopicState.ts gives:
 * berryCostume.test.ts checks every id still exists in pathwayMap.ts, and that
 * every Unit 6 node is listed, so a new spectroscopy lesson fails a test
 * instead of quietly wearing the lab coat.
 */
export const SPECTROSCOPY_NODES: ReadonlySet<string> = new Set([
  // Unit 2's ring current lesson is an NMR reading lesson that links to Unit 6.
  "u2-nmr",
  "u6-dou",
  "u6-ir",
  "u6-hnmr",
  "u6-cnmr",
  "u6-ms",
  "u6-2d",
  "u6-uv",
  // Unit 6's rebuilt road (Orgo II units run, 30 Nov): its practice lessons and
  // three checkpoints are all spectrum reading. A checkpoint that is a graded
  // final still dresses as the referee, because surfaceForNode checks that first.
  "u6-quiz-a",
  "u6-topicity",
  "u6-split",
  "u6-shift",
  "u6-quiz-b",
  "u6-pieces",
  "u6-isomers",
  "u6-solve",
  "u6-rxn-spectra",
  "u6-quiz-c",
]);

/**
 * The surface a lesson node stands for, so a lesson dresses the berry from the
 * same table as the tabs do. First match wins, and the order is the decision:
 *
 * 1. A graded final is the referee, wherever it sits, because "does not cheer
 *    mid quiz" is the one costume rule that changes what the berry may do.
 * 2. Spectroscopy is the trench, branch or not: the topic is the more specific
 *    signal, and 2D NMR is still structure work.
 * 3. A branch is the backpack: the student stepped off the spine.
 * 4. The boss keeps the lab coat (see SURFACE_COSTUME).
 * 5. A `video` node opens on an explainer, a concept lesson, so the tweed.
 * 6. Everything else is practice on a reaction: the lab coat.
 */
export function surfaceForNode(node: CostumeNodeFacts): BerrySurface {
  if (node.final === true || node.role === "quiz") return "unitQuiz";
  if (SPECTROSCOPY_NODES.has(node.id)) return "spectroscopyNode";
  if (node.kind === "branch") return "branchNode";
  if (node.kind === "boss") return "bossNode";
  if (node.role === "video") return "conceptNode";
  return "reactionNode";
}

/** The costume for a lesson node. A missing node gets the default lab coat. Never `nightcap`. */
export function costumeForNode(node: CostumeNodeFacts | null | undefined): BerryCostume {
  if (node === null || node === undefined) return DEFAULT_COSTUME;
  return costumeForSurface(surfaceForNode(node));
}
