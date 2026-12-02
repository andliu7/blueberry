/**
 * Which questions a revisit asks (DESIGN H3): REVISIT_ITEMS per skill at the
 * skill's top rung, up to REVISIT_SKILLS skills, mixed so two questions on
 * the same skill never sit side by side when another skill is there to go
 * between them (interleaving: picking the method is part of the skill).
 * Never a question the skill showed last time, when the pool has another.
 * Pure: the pools come in as a function.
 */

import { pickItem, topRungOf, startLadder, type LadderItem } from "./ladder";
import { REVISIT_ITEMS, REVISIT_SKILLS, type SkillMemory } from "./revisit";

export interface RevisitQuestion {
  readonly skill: string;
  readonly id: string;
}

/** The questions for one skill. Fewer than REVISIT_ITEMS only when the pool holds fewer. */
export function questionsFor(memory: SkillMemory, items: readonly LadderItem[]): readonly string[] {
  if (items.length === 0) return [];
  const top = topRungOf(items);
  // Rotate the pool by how many revisits this skill has had, so the questions change each time.
  const offset = items.length === 0 ? 0 : memory.revisits % items.length;
  const rotated = [...items.slice(offset), ...items.slice(0, offset)];
  const ladder = startLadder(memory.skill, top);
  const picked: string[] = [];
  const seen = new Set<string>(memory.lastItems);
  while (picked.length < REVISIT_ITEMS) {
    let id = pickItem(rotated, ladder, seen);
    // The pool is too small to avoid last time's questions: allow them, but never twice in one revisit.
    if (id === null) id = pickItem(rotated, ladder, new Set(picked));
    if (id === null) break;
    picked.push(id);
    seen.add(id);
  }
  return picked;
}

/** The whole session: due skills in the order given (dueSkills already ranked them), mixed round robin. */
export function planRevisit(due: readonly SkillMemory[], itemsFor: (skill: string) => readonly LadderItem[]): readonly RevisitQuestion[] {
  const lists: RevisitQuestion[][] = [];
  for (const memory of due) {
    if (lists.length >= REVISIT_SKILLS) break;
    const ids = questionsFor(memory, itemsFor(memory.skill));
    if (ids.length > 0) lists.push(ids.map((id) => ({ skill: memory.skill, id })));
  }
  const out: RevisitQuestion[] = [];
  for (let round = 0; lists.some((list) => list.length > round); round += 1) {
    for (const list of lists) {
      const question = list[round];
      if (question !== undefined) out.push(question);
    }
  }
  return out;
}

/** Each skill's tally from a finished session: right first try, of asked. */
export function tallyBySkill(questions: readonly RevisitQuestion[], right: ReadonlyMap<string, boolean>): ReadonlyMap<string, { readonly right: number; readonly asked: number; readonly items: readonly string[] }> {
  const out = new Map<string, { right: number; asked: number; items: string[] }>();
  for (const question of questions) {
    const answered = right.get(`${question.skill}|${question.id}`);
    if (answered === undefined) continue;
    const row = out.get(question.skill) ?? { right: 0, asked: 0, items: [] };
    row.asked += 1;
    if (answered) row.right += 1;
    row.items.push(question.id);
    out.set(question.skill, row);
  }
  return out;
}
