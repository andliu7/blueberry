/** What a tapped atom says about its lone pairs. Pure, so a test reads it. */
export function pairText(element: string, pairs: number): string {
  return `${element}: ${pairs === 0 ? "no lone pairs" : pairs === 1 ? "1 lone pair" : `${pairs} lone pairs`}`;
}
