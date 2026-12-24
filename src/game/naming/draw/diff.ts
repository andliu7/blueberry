/**
 * What differs between the molecule asked for and the one drawn, in one line.
 *
 * WHY THIS IS NOT CHEMISTRY ON THE DEVICE. Both molecules arrive here as
 * specs the generator already checked (scripts/gen_name_draw.py): "chain of 4,
 * OH on carbon 1, methyl on carbon 2". Comparing two specs is comparing two
 * small records, in the order a student builds a name: the parent, its
 * length, the main group, where the group sits, then the substituents.
 * The first difference found is the one reported, so a miss says one thing.
 *
 * Pure and DOM-free so the web suite can hold it.
 */
import type { Group, NameSpec, SubKind } from "./types";

export type DiffKind = "parent" | "length" | "group" | "groupPosition" | "substituent" | "substituentPosition" | "same";

export interface Difference {
  readonly kind: DiffKind;
  readonly says: string;
}

const ROOT: Readonly<Record<number, string>> = { 1: "Meth", 2: "Eth", 3: "Prop", 4: "But", 5: "Pent", 6: "Hex", 7: "Hept" };

/** The class of compound each ending means, and the ending itself. */
const GROUP: Readonly<Record<Group, { readonly a: string; readonly ending: string; readonly mark: string }>> = {
  ol: { a: "an alcohol", ending: "-ol", mark: "OH" },
  amine: { a: "an amine", ending: "-amine", mark: "NH\u2082" },
  one: { a: "a ketone", ending: "-one", mark: "carbonyl" },
  al: { a: "an aldehyde", ending: "-al", mark: "carbonyl" },
  oic: { a: "a carboxylic acid", ending: "-oic acid", mark: "acid group" },
  ene: { a: "an alkene", ending: "-ene", mark: "double bond" },
  yne: { a: "an alkyne", ending: "-yne", mark: "triple bond" },
};

/** One substituent, and two of them, in words. */
const SUB: Readonly<Record<SubKind, { readonly one: string; readonly many: string; readonly bare: string }>> = {
  bromo: { one: "a bromine", many: "bromines", bare: "bromine" },
  ethyl: { one: "an ethyl group", many: "ethyl groups", bare: "ethyl group" },
  methyl: { one: "a methyl group", many: "methyl groups", bare: "methyl group" },
};

const COUNT = ["no", "one", "two", "three", "four"] as const;

/** The stem as the name writes it: "But-" or "Cyclohex-". */
function stem(spec: NameSpec): string {
  const root = ROOT[spec.n] ?? "";
  return spec.parent === "ring" ? `Cyclo${root.toLowerCase()}-` : `${root}-`;
}

/** The parent benzene names the lessons use, and what each one is. */
function benzeneMeans(group: Group): string {
  if (group === "ol") return "Phenol is a benzene ring with an OH on it.";
  if (group === "amine") return "Aniline is a benzene ring with an NH\u2082 on it.";
  return "Benzoic acid is a benzene ring with a carboxylic acid group on it.";
}

/**
 * The class of compound a drawing is, in words. A group on a benzene ring
 * makes a different class from the same group on a chain: an OH on benzene
 * is a phenol, not an alcohol, and courses teach the two apart (round 1
 * critic, 22 Dec). The spec says which parent the group is on, so this is a
 * lookup, not chemistry; a test holds it against the checked names.
 */
export function classOf(spec: NameSpec): string {
  if (spec.group === null) return "a molecule with no main group";
  if (spec.parent === "benzene") {
    if (spec.group === "ol") return "a phenol";
    if (spec.group === "amine") return "an aniline";
    if (spec.group === "oic") return "a benzoic acid";
  }
  return GROUP[spec.group].a;
}

/** How the carbons of this molecule are numbered, as one short sentence. Empty when any end will do. */
export function numberingTip(spec: NameSpec): string {
  if (spec.group === null) return "";
  if (spec.parent !== "chain") {
    if (spec.group === "ene") return "The double bond is carbons 1 and 2 of the ring.";
    return `Carbon 1 is the ring carbon that holds the ${GROUP[spec.group].mark}.`;
  }
  if (spec.group === "al") return "Carbon 1 is the carbonyl carbon, at the end of the chain.";
  if (spec.group === "oic") return "Carbon 1 is the acid carbon.";
  return `Number the chain from the end nearer the ${GROUP[spec.group].mark}.`;
}

function carbons(locants: readonly number[]): string {
  if (locants.length === 1) return `carbon ${locants[0]}`;
  return `carbons ${locants.slice(0, -1).join(", ")} and ${locants[locants.length - 1]}`;
}

function locantsOf(spec: NameSpec, kind: SubKind): number[] {
  return spec.subs
    .filter(([, k]) => k === kind)
    .map(([locant]) => locant)
    .sort((a, b) => a - b);
}

function withTip(line: string, asked: NameSpec): string {
  const tip = numberingTip(asked);
  return tip === "" ? line : `${line} ${tip}`;
}

/** The first thing that differs between the molecule asked for and the one drawn. */
export function describeDifference(asked: NameSpec, drew: NameSpec): Difference {
  // 1. Chain, ring or benzene.
  if (asked.parent !== drew.parent) {
    let says: string;
    if (asked.parent === "chain") says = `You drew a ring. ${stem(asked)} is an open chain of ${asked.n} carbons.`;
    else if (drew.parent === "chain") {
      says =
        asked.parent === "ring"
          ? `You drew an open chain. Cyclo- means the ${asked.n} carbons close into a ring.`
          : "You drew an open chain. This name is built on a benzene ring.";
    } else if (asked.parent === "ring") {
      says = `You drew a benzene ring. ${stem(asked)} is a ring of ${asked.n} carbons ${asked.group === "ene" ? "with one double bond" : "joined by single bonds"}.`;
    } else says = "Your ring is not a benzene ring. Benzene has three double bonds, one on every other ring bond.";
    return { kind: "parent", says };
  }

  // 2. How many carbons in it.
  if (asked.n !== drew.n) {
    const says =
      asked.parent === "chain"
        ? `Your main chain has ${drew.n} carbon${drew.n === 1 ? "" : "s"}. ${stem(asked)} means ${asked.n}.`
        : `Your ring has ${drew.n} carbons. ${stem(asked)} means ${asked.n}.`;
    return { kind: "length", says };
  }

  // 3. The main group.
  if (asked.group !== drew.group) {
    let says: string;
    if (asked.group === null) says = `You drew ${classOf(drew)}. Nothing in this name asks for one.`;
    else {
      const means = asked.parent === "benzene" ? benzeneMeans(asked.group) : `The ending ${GROUP[asked.group].ending} means ${GROUP[asked.group].a}.`;
      // "No OH", not "no main group": the drawing may well hold a bromine, and the student should hear which piece is missing.
      says = drew.group === null ? `Your drawing has no ${GROUP[asked.group].mark}. ${means}` : `You drew ${classOf(drew)}. ${means}`;
    }
    return { kind: "group", says };
  }

  // 4. Where the main group sits.
  if (asked.group !== null && asked.at !== drew.at) {
    const mark = GROUP[asked.group].mark;
    const says =
      asked.group === "ene" || asked.group === "yne"
        ? `Your ${mark} starts at carbon ${drew.at}. The name starts it at carbon ${asked.at}.`
        : `Your ${mark} is on carbon ${drew.at}. The name puts it on carbon ${asked.at}.`;
    return { kind: "groupPosition", says: withTip(says, asked) };
  }

  // 5. Which substituents, then where they sit.
  const kinds: readonly SubKind[] = ["bromo", "ethyl", "methyl"];
  for (const kind of kinds) {
    const want = locantsOf(asked, kind).length;
    const have = locantsOf(drew, kind).length;
    if (want === have) continue;
    const words = SUB[kind];
    const wanted = want === 0 ? `no ${words.bare}` : want === 1 ? words.one : `${COUNT[want]} ${words.many}`;
    const had = have === 0 ? "none" : COUNT[have];
    const says = have > want ? `Your drawing has ${have === 1 ? words.one : `${COUNT[have]} ${words.many}`}. The name has ${want === 0 ? "none" : COUNT[want]}.` : `The name has ${wanted}. Your drawing has ${had}.`;
    return { kind: "substituent", says };
  }
  for (const kind of kinds) {
    const want = locantsOf(asked, kind);
    const have = locantsOf(drew, kind);
    if (want.join() === have.join()) continue;
    const words = SUB[kind];
    const says =
      want.length === 1
        ? `Your ${words.bare} is on ${carbons(have)}. The name puts it on ${carbons(want)}.`
        : `Your ${words.many} are on ${carbons(have)}. The name puts them on ${carbons(want)}.`;
    return { kind: "substituentPosition", says: withTip(says, asked) };
  }
  return { kind: "same", says: "" };
}

/**
 * The name read aloud, part by part, for the tray after the answer is settled:
 * "But- is a chain of 4 carbons. -1-ol puts an OH on carbon 1. 2-methyl puts a
 * methyl group on carbon 2."
 */
export function readName(spec: NameSpec): string {
  return readNameParts(spec).join(" ");
}

/** The same reading, one sentence per part of the name, so the tray can set each on its own line. */
export function readNameParts(spec: NameSpec): string[] {
  const parts: string[] = [];
  const subWords = (kind: SubKind, locants: readonly number[]) =>
    `${locants.length === 1 ? SUB[kind].one : `${COUNT[locants.length]} ${SUB[kind].many}`} on ${carbons(locants)}`;
  if (spec.parent === "benzene" && spec.group === null && spec.subs.length === 1 && spec.subs[0]![1] === "methyl") {
    // The one retained name asked: toluene.
    return ["Toluene is a benzene ring with a methyl group on it."];
  }
  if (spec.parent === "benzene") {
    parts.push(spec.group === null ? "Benzene is a ring of 6 carbons with three double bonds." : benzeneMeans(spec.group));
  } else {
    parts.push(spec.parent === "chain" ? `${stem(spec)} is a chain of ${spec.n} carbon${spec.n === 1 ? "" : "s"}.` : `${stem(spec)} is a ring of ${spec.n} carbons.`);
    if (spec.group !== null) {
      const g = GROUP[spec.group];
      if (spec.group === "al") parts.push("The ending -al makes carbon 1 an aldehyde carbonyl.");
      else if (spec.group === "oic") parts.push("The ending -oic acid makes carbon 1 a carboxylic acid.");
      else if (spec.group === "ene" || spec.group === "yne") parts.push(`The ending ${g.ending} puts a ${g.mark} between carbons ${spec.at} and ${(spec.at ?? 0) + 1}.`);
      else if (spec.group === "one") parts.push(`The ending -one makes carbon ${spec.at} a carbonyl.`);
      else parts.push(`The ending ${g.ending} puts an ${g.mark} on carbon ${spec.at}.`);
    }
  }
  const kinds: readonly SubKind[] = ["bromo", "ethyl", "methyl"];
  const placed = kinds.filter((kind) => locantsOf(spec, kind).length > 0);
  if (placed.length > 0) {
    const lead = spec.subs.length === 1 ? "The prefix adds" : "The prefixes add";
    // One group on a ring or on benzene has no number in the name.
    const noNumber = spec.subs.length === 1 && spec.group === null && spec.parent !== "chain";
    parts.push(
      noNumber
        ? `${lead} ${SUB[placed[0]!].one}. With one group on the ring, every carbon is the same, so it needs no number.`
        : `${lead} ${placed.map((kind) => subWords(kind, locantsOf(spec, kind))).join(" and ")}.`,
    );
  }
  return parts;
}
