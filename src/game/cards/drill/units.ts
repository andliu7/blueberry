/**
 * Which units have a reaction drill, and how big each is. Small on purpose:
 * the Cards shelf imports only this (and the generated index of counts), so
 * listing every unit's drill loads none of the drill itself.
 */
import { DRILL_UNITS } from "./index.generated";

/** Units with a drill. A unit with no reaction rows has no entry, so it shows no drill row. */
export function drillUnits(): readonly { readonly unit: string; readonly families: number; readonly items: number }[] {
  return DRILL_UNITS.filter((u) => u.items > 0);
}

export function hasDrill(unit: string): boolean {
  return drillUnits().some((u) => u.unit === unit);
}

/** How many reaction types the unit's bank holds. */
export function drillCount(unit: string): number {
  return drillUnits().find((u) => u.unit === unit)?.families ?? 0;
}
