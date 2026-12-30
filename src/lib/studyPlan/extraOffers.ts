/** The extras a student can add today, each with the page it opens. One with nothing to do in it is left out. */
import type { EconomyEvent, PlanExtra } from "@blueberry/economy";
import { hrefForSandbox, hrefForTab } from "@/game/app/routes";
import { SECTION_UNITS, sectionDecksFor, sectionDeckSize, type SectionDeckRef } from "@/game/cards/sections/sectionDecks";
import { sectionDeckHref } from "@/game/cards/sections/sectionRoute";
import { isDue, isSuspended, type DeckSnapshot } from "@/game/cards/types";
import { PATHWAY_UNITS } from "@/game/demo/pathwayMap";
import { goldOpensAt, type MechProgress } from "@/game/sandbox/mechanismProgress";
import { sectionKey } from "@/game/syllabus/syllabusPlan";
import { savedPlan } from "@/game/syllabus/syllabusWeeks";
import { statusOf } from "@/game/tabs/pathway/pathwayState";
import { pathStatus } from "@/game/tabs/pathway/sectionStarts";
import { EXTRA_CARDS, setDecks } from "./extras";
import type { StudyPlan } from "./plan";
import { lessonDoor } from "./work";

export interface ExtraOffer {
  readonly extra: PlanExtra;
  readonly title: string;
  readonly href: string;
  /** The lesson it starts, which costs what it costs on the Path. */
  readonly node?: string;
}

/** Cards in the deck with something to do: never rated, due again, or worked since Flashcards was added (so a deck half done stays on offer). */
function cardsToDo(deck: SectionDeckRef, cards: DeckSnapshot, now: number, worked: ReadonlySet<string>): number {
  const held = cards.decks[deck.id];
  const resting = (held?.cardIds ?? []).filter((id) => {
    const state = cards.review[id];
    if (isSuspended(state)) return true;
    if (state === undefined || state.lastRating === null || worked.has(id)) return false;
    // The Cards tab only brings a deck's cards back once it is in the student's review.
    return !(held?.inPlan === true && isDue(state, new Date(now)));
  }).length;
  return sectionDeckSize(deck) - resting;
}

/**
 * A deck the plan has not set, or null when there is none worth opening. It
 * looks back, never ahead: first the unit the plan is in, where only a deck
 * whose lessons are all finished counts, then the units before it, nearest
 * first, down to the Orgo I review.
 */
function extraDeck(plan: StudyPlan, { today, journal, cards, now, worked }: OfferFacts): SectionDeckRef | null {
  const next = plan.items.find((item) => item.kind === "lesson" && item.doneAt === null) ?? plan.items.find((item) => item.kind === "lesson");
  const current = SECTION_UNITS.indexOf(next?.ref?.unit ?? plan.unitIds[0] ?? "");
  const set = setDecks(plan, today);
  const left = new Set(savedPlan()?.notCovered ?? []);
  const cleared = new Set(journal.flatMap((event) => (event.kind === "node_cleared" ? [event.nodeId] : event.kind === "tested_out" ? event.nodeIds : [])));
  for (let at = current; at >= 0; at--) {
    const unit = SECTION_UNITS[at]!;
    if (left.has(unit)) continue;
    const deck = sectionDecksFor(unit).find((entry) => {
      if (entry.key === "side" || set.has(entry.id) || left.has(sectionKey(unit, Number(entry.key)))) return false;
      if (at === current && !entry.lessons.every((id) => cleared.has(id))) return false;
      return cardsToDo(entry, cards, now, worked) >= EXTRA_CARDS;
    });
    if (deck !== undefined) return deck;
  }
  return null;
}

/** What the extras are worked out from. */
export interface OfferFacts {
  readonly today: string;
  readonly journal: readonly EconomyEvent[];
  readonly reactions: MechProgress;
  readonly cards: DeckSnapshot;
  readonly now: number;
  /** Cards worked since Flashcards was added today. */
  readonly worked: ReadonlySet<string>;
}

export function extraOffers(plan: StudyPlan, facts: OfferFacts): readonly ExtraOffer[] {
  const { journal, reactions, now } = facts;
  const offers: ExtraOffer[] = [{ extra: "daily_reaction", title: "Reaction of the Day", href: hrefForTab("pathway", "reactions") }];

  const gold = Object.entries(reactions.byId).find(([, record]) => {
    const opens = goldOpensAt(record);
    return opens !== null && opens <= now;
  });
  if (gold !== undefined) offers.push({ extra: "gold_redraw", title: "Redraw one for gold", href: hrefForSandbox("mechanism", gold[0]) });

  const set = new Set(plan.items.map((item) => item.ref?.node));
  const { status } = pathStatus(PATHWAY_UNITS, journal);
  const units = [...PATHWAY_UNITS].sort((a, b) => Number(plan.unitIds.includes(b.id)) - Number(plan.unitIds.includes(a.id)));
  const quest = units
    .flatMap((unit) => unit.nodes)
    .find((node) => node.kind === "branch" && node.playable !== undefined && !set.has(node.id) && ["open", "current"].includes(statusOf(status, node.id).state));
  const questHref = quest === undefined ? undefined : lessonDoor(quest.id)?.href;
  if (quest !== undefined && questHref !== undefined) offers.push({ extra: "side_quest", title: `Side quest: ${quest.title}`, href: questHref, node: quest.id });

  // Opens in Learn, the mode that teaches. A card worked in any mode counts (extras.ts).
  const deck = extraDeck(plan, facts);
  if (deck !== null) offers.push({ extra: "cards", title: `Flashcards: ${deck.unitId === "u0" ? "Orgo I review" : deck.unitLabel}, ${deck.title.replace(/^Section \d+: /, "")}`, href: sectionDeckHref(deck.unitId, deck.key, "learn") });
  return offers;
}
