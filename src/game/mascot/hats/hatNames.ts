/** What each hat is called, and one plain line about it. Loaded with the level sheet, not the first paint. */
import type { BloomHat } from "../bloomHats";

export const HAT_NAMES: Readonly<Record<BloomHat, { readonly name: string; readonly line: string }>> = {
  tophat: { name: "Top hat", line: "Bloom did not evolve. Bloom got a hat." },
  bell: { name: "Blossom", line: "A blueberry flower, worn upside down." },
  flask: { name: "Flask", line: "An Erlenmeyer flask. Please do not shake." },
  alchemist: { name: "Alchemist", line: "From before chemistry kept notes." },
  ring: { name: "Ring crown", line: "Six carbons, one crown." },
};
