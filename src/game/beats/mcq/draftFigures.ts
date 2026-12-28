/**
 * The drawings of a course draft that is loaded only on a dev server (src/game/orgo1).
 *
 * The draft's file registers its tables here when it loads, and the lookups in mcqFigures.ts, moleculeCards.ts
 * and ../sortFigures.ts fall back to them last. So this file never names the draft, and on the live site the
 * tables stay empty.
 */
import type { McqVisual, NamedFigure } from "./mcqFigures";

type Drawings = Readonly<Record<string, NamedFigure>>;

export interface DraftFigures {
  readonly visuals: Readonly<Record<string, McqVisual>>;
  readonly tiles: Readonly<Record<string, Drawings>>;
  readonly sorts: Readonly<Record<string, Drawings>>;
  readonly cards: Readonly<Record<string, Readonly<Record<string, "a" | "b">>>>;
}

let tables: DraftFigures = { visuals: {}, tiles: {}, sorts: {}, cards: {} };

export function registerDraftFigures(next: DraftFigures): void {
  tables = next;
}

export function draftFigures(): DraftFigures {
  return tables;
}
