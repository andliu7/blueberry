/**
 * The RDKit SMILES behind premade section cards, for choiceModel.ts: which
 * other cards' products may be offered, and never a card's own start. The
 * cards in the store carry only a `secfig:` tag, so the SMILES are read from
 * the unit's generated seed file (its own small chunk, fetched once per unit).
 *
 * Returns undefined while loading, then a map by card id. A list with no
 * section cards gets an empty map at once, so nothing waits for nothing.
 */
import { useEffect, useMemo, useState } from "react";
import { loadUnitCards } from "../../cards/sections/sectionDecks";
import { sectionFigureOf } from "../../cards/sections/sectionRoute";
import type { Card } from "../../cards/types";
import type { SectionSmiles } from "./choiceModel";

const EMPTY: ReadonlyMap<string, SectionSmiles> = new Map();

export function useSectionSmiles(cards: readonly Card[]): ReadonlyMap<string, SectionSmiles> | undefined {
  const units = useMemo(() => {
    const out = new Set<string>();
    for (const card of cards) {
      const ref = sectionFigureOf(card);
      if (ref !== null) out.add(ref.unitId);
    }
    return [...out].sort().join(",");
  }, [cards]);
  const [loaded, setLoaded] = useState<{ readonly units: string; readonly map: ReadonlyMap<string, SectionSmiles> } | null>(null);

  useEffect(() => {
    if (units.length === 0) return;
    let live = true;
    Promise.all(units.split(",").map((unit) => loadUnitCards(unit).catch(() => [])))
      .then((lists) => {
        const map = new Map<string, SectionSmiles>();
        for (const seeds of lists) {
          for (const seed of seeds) map.set(seed.id, { reactants: seed.reactants ?? [], products: seed.products ?? [] });
        }
        if (live) setLoaded({ units, map });
      })
      .catch(() => live && setLoaded({ units, map: EMPTY }));
    return () => {
      live = false;
    };
  }, [units]);

  if (units.length === 0) return EMPTY;
  return loaded !== null && loaded.units === units ? loaded.map : undefined;
}
