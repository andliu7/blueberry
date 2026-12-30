/** What each hat is called, and one plain line about it. Loaded with the level sheet, not the first paint. */
import type { BloomHat } from "../bloomHats";

export const HAT_NAMES: Readonly<Record<BloomHat, { readonly name: string; readonly line: string }>> = {
  tophat: { name: "Top hat", line: "Bloom did not evolve. Bloom got a hat." },
  bell: { name: "Blossom", line: "A blueberry flower, worn upside down." },
  flask: { name: "Flask", line: "An Erlenmeyer flask. Please do not shake." },
  alchemist: { name: "Alchemist", line: "From before chemistry kept notes." },
  ring: { name: "Ring crown", line: "Six carbons, one crown." },
  straw: { name: "Straw hat", line: "For a long day of picking." },
  bowler: { name: "Bowler", line: "Seventy-six reactions, no help." },
  laurel: { name: "Gold laurel", line: "Gold does not tarnish." },
  gradcap: { name: "Grad cap", line: "Two thousand cards, one tassel." },
  hardhat: { name: "Hard hat", line: "For getting over the hill." },
  bow: { name: "Gift bow", line: "Bloom is the present now." },
  sweatband: { name: "Sweatband", line: "For going back and getting it." },
  beanie: { name: "Beanie", line: "Warm at any rate." },
  explorer: { name: "Explorer hat", line: "Off the main path, on purpose." },
  chef: { name: "Chef hat", line: "Reaction of the day, served." },
};
