/**
 * "Need a refresher?" under a finished reaction (owner, 25 Dec 2026: point at
 * the exact idea, such as electronegativity or the octet rule, and link to it;
 * never say "go back to Orgo I").
 *
 * Each topic is one line to read on the spot and the Unit 0 page that teaches
 * it. Lines shared with the lesson intros come from keepInMind.ts, so the
 * wording lives in one place.
 */
import { hrefForLesson } from "../app/routes";
import { KEEP_IN_MIND } from "../content/intro/keepInMind";

export interface ReviewTopic {
  readonly id: string;
  readonly label: string;
  readonly line: string;
  /** The page to open, and what that page is called. */
  readonly node: string;
  readonly page: string;
}

const TOPICS = {
  electronegativity: { ...KEEP_IN_MIND.electronegativity, node: "u0-nuc-elec", page: "Nucleophiles and electrophiles" },
  octet: {
    label: "Octet rule",
    line: "Carbon holds 8 electrons at most, which is four bonds. To make a fifth, one of the old ones has to break.",
    node: "u0-bonding",
    page: "Bonds and formal charge",
  },
  charge: {
    label: "Formal charge",
    line: "Count the electrons an atom brought, then take away the ones it owns now. Each bond counts as one.",
    node: "u0-bonding",
    page: "Bonds and formal charge",
  },
  leaving: { ...KEEP_IN_MIND["leaving-group"], node: "u0-subst-elim", page: "SN1, SN2, E1, E2 at a glance" },
  carbocation: { ...KEEP_IN_MIND.carbocation, node: "u0-subst-elim", page: "SN1, SN2, E1, E2 at a glance" },
  basicity: { ...KEEP_IN_MIND.basicity, node: "u0-acids", page: "Acids and bases" },
  nucleophile: { ...KEEP_IN_MIND.nucleophile, node: "u0-nuc-elec", page: "Nucleophiles and electrophiles" },
  arrows: { ...KEEP_IN_MIND.arrows, node: "u0-arrows", page: "Curved arrows" },
} as const;

type TopicId = keyof typeof TOPICS;

const BY_FAMILY: Readonly<Record<string, readonly TopicId[]>> = {
  sn2: ["electronegativity", "octet", "leaving", "charge"],
  sn1: ["carbocation", "leaving", "charge"],
  e1: ["carbocation", "leaving", "basicity"],
  e2: ["basicity", "leaving", "octet"],
};
const ANY_REACTION: readonly TopicId[] = ["nucleophile", "octet", "charge", "arrows"];

/** The ideas a reaction leans on, in the order its explanation uses them. */
export function reviewTopics(family: string): readonly ReviewTopic[] {
  return (BY_FAMILY[family] ?? ANY_REACTION).map((id) => ({ id, ...TOPICS[id] }));
}

export const reviewHref = (topic: ReviewTopic): string => hrefForLesson(topic.node);

const BR_PULLS = "Br pulls harder on the electrons it shares with carbon, so the carbon is partly positive (δ+).";
const BR_LEAVES = "Br⁻ is stable on its own. That makes it a good leaving group.";
const makesRoom = (nucleophile: string) =>
  `${nucleophile} lone pair goes to that carbon. Carbon can't hold more than 8 electrons, so the C-Br pair leaves with Br.`;

/**
 * The reaction told as cause and effect, one idea a line, for the finished card. Only the reactions listed have one;
 * the rest show their own closing line. General facts only: anything about a drawn structure comes from the generator.
 */
const EXPLAINED: Readonly<Record<string, readonly string[]>> = {
  "sn2-bromomethane-hydroxide": [BR_PULLS, makesRoom("Hydroxide's"), BR_LEAVES],
  "sn2-bromomethane-methoxide": [BR_PULLS, makesRoom("Methoxide's"), BR_LEAVES],
};

export function explanationFor(id: string): readonly string[] | null {
  return EXPLAINED[id] ?? null;
}
