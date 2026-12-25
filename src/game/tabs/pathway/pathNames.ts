/**
 * THE NAME BESIDE EVERY NODE on the path (owner, 25 Dec 2026: "there should be
 * labels with the name of the lesson. make sure it fits and doesn't cut off,
 * but if it's too long idk maybe a shorter version").
 *
 * A title that fits in two short lines is shown as it is. One that does not has
 * an authored short name here, by node id. Only the label is shorter: the
 * popup, the lesson and what a screen reader hears keep the full title.
 *
 * Pure, so test/pathNames.test.ts can check every node in every unit.
 */

/** Letters that fit on one line beside a lesson on the narrowest phone, and under a side quest. */
export const LINE_CHARS = Object.freeze({ main: 14, side: 12 });
export const MAX_LINES = 2;

/** An invisible place where a long word may break, with a hyphen drawn only if it does. */
const SHY = "\u00AD";

export const SHORT_NAMES: Readonly<Record<string, string>> = Object.freeze({
  // Unit 1
  "u1-allylic": "Allylic resonance",
  "u1-quiz-a": "Stability checkpoint",
  "u1-12v14": "1,2 vs 1,4 addition",
  "u1-kvt": "Kinetic vs thermodynamic",
  "u1-energy-diagram": "Energy diagrams",
  "u1-quiz-b": "Addition checkpoint",
  "u1-quiz-c": "Halogenation checkpoint",
  "u1-mo": "π MO ladders",
  "u1-ied": "Inverse Diels–Alder",
  "u1-da-stereo": "Diels–Alder stereo",
  // Unit 2
  "u2-energy": "Energy and Keq",
  "u2-quiz-a": "Acids checkpoint",
  "u2-huckel": "Hückel 4n+2",
  "u2-annulene": "Annulenes",
  "u2-nmr": "Ring-current NMR",
  "u2-quiz-b": "Aromaticity checkpoint",
  "u2-nomen": "Ortho, meta, para",
  "u2-nomen-priority": "Naming priority",
  "u2-quiz-c": "Ring groups checkpoint",
  // Unit 3
  "u3-arenium": "Arenium mechanism",
  "u3-hetero-eas": "Pyrrole and pyridine",
  "u3-activation": "Ring activation",
  "u3-quiz-a": "Directing checkpoint",
  "u3-sulfo": "Sulfonation",
  "u3-gk": "Gattermann–Koch",
  "u3-c-to-ch2": "Carbonyl → CH₂",
  "u3-quiz-c": "Conversions checkpoint",
  "u3-quiz-d": "Sequencing checkpoint",
  // Unit 4
  "u4-lg-order": "Leaving-group order",
  "u4-benzyne": "Benzyne mechanism",
  "u4-isotope": "Isotope proof",
  "u4-quiz-c": "Routes checkpoint",
  // Unit 5
  "u5-pinacol": "Pinacol",
  "u5-swern": "Swern, DMP, TEMPO",
  "u5-williamson": "Williamson ether",
  "u5-quiz-b": "Oxidation checkpoint",
  "u5-alkoxymerc": `Alkoxy${SHY}mercuration`,
  "u5-quiz-c": "Epoxidation checkpoint",
  "u5-ep-base": "Epoxide opening, base",
  "u5-ep-acid": "Epoxide opening, acid",
  "u5-syn-diol": "Syn diols",
  "u5-diol-cleave": "Diol cleavage",
  "u5-anti-diol": "Anti diols",
  "u5-quiz-d": "Diols checkpoint",
  // Unit 6
  "u6-quiz-a": "Formula checkpoint",
  "u6-split": "n + 1 splitting",
  "u6-quiz-b": "Proton NMR checkpoint",
  "u6-solve": "Structure from spectra",
  "u6-quiz-c": "Structure checkpoint",
  // Unit 7
  "u7-mechanism": "Carbonyl addition",
  "u7-grignard": "Grignard addition",
  "u7-mpv": "MPV reduction",
  "u7-quiz-a": "Addition checkpoint",
  "u7-protect": "Acetal protection",
  "u7-quiz-b": "Acetals checkpoint",
  "u7-derivative-tests": "Carbonyl tests",
  "u7-ald-to-acid": "Aldehyde → acid",
  "u7-quiz-c": "Imines checkpoint",
  "u7-hwe": "HWE reaction",
  "u7-12v14": "1,2 vs 1,4 on enones",
  "u7-quiz-d": "Wittig checkpoint",
  // Unit 8
  "u8-naming": "Derivative names",
  "u8-quiz-a": "Acidity checkpoint",
  "u8-hvz": "HVZ reaction",
  "u8-steglich": "Steglich",
  "u8-quiz-b": "Acyl chlorides checkpoint",
  "u8-diazomethane": `Diazo${SHY}methane`,
  "u8-transester": `Trans${SHY}esterification`,
  "u8-quiz-c": "Esters checkpoint",
  "u8-decarb": `Decarb${SHY}oxylation`,
  "u8-quiz-d": "Amides checkpoint",
  "u8-dibal": "DIBAL-H reduction",
  "u8-organomet": `Organo${SHY}metallics`,
  "u8-quiz-e": "Reductions checkpoint",
  // Unit 9
  "u9-enolate-res": "Enolate resonance",
  "u9-kvt-enolate": "Kinetic vs thermo enolate",
  "u9-quiz-a": "Enolates checkpoint",
  "u9-halo-acid": "Halogenation in acid",
  "u9-halo-base": "Halogenation in base",
  "u9-stork": "Stork alkylation",
  "u9-acetoacetic": "Acetoacetic ester",
  "u9-quiz-b": "Alkylation checkpoint",
  "u9-directed": "Directed aldol",
  "u9-retro": "C–C disconnection",
  "u9-quiz-e": "Michael checkpoint",
  // Unit 10
  "u10-basicity": "Base or nucleophile",
  "u10-direct-alk": "Direct alkylation",
  "u10-quiz-a": "Lone pair checkpoint",
  "u10-curtius": "Curtius",
  "u10-quiz-b": "Synthesis checkpoint",
  "u10-acyl-protect": "Amine protection",
  "u10-quiz-c": "Aniline checkpoint",
  "u10-diazo-route": "NH₂ as a director",
  "u10-retro": "Amine routes",
  "u10-quiz-d": "Diazonium checkpoint",
  // Unit 12
  "u12-22": `[2+2] cyclo${SHY}addition`,
  "u12-15h": "[1,5]-H shifts",
  // Unit 13
  "u13-fischer": "Fischer projections",
  "u13-kiliani": "Kiliani–Fischer",
  "u13-oxidation": "Sugar oxidation",
  "u13-quiz-c": "Reactions checkpoint",
  // Units 14 and 15
  "u14-orthogonal": "Orthogonal protection",
  "u15-boss": "Multistep synthesis",
});

/**
 * The name drawn beside a node. A unit's own checkpoint is named by its number
 * ("Unit 3 checkpoint"), because its full title is the whole unit name.
 */
export function pathName(node: { readonly id: string; readonly title: string }): string {
  const short = SHORT_NAMES[node.id];
  if (short !== undefined) return short;
  const check = /^u(\d+)-check$/.exec(node.id);
  return check === null ? node.title : `Unit ${check[1]} checkpoint`;
}

/**
 * A name cut into lines the way the browser cuts it: after a space, a slash, a
 * dash or a hyphen, and at an invisible break. A piece longer than a line stays
 * whole, so the test can see that it is too long.
 */
export function nameLines(name: string, chars: number): readonly string[] {
  const pieces = name.match(/[^\s/–\-\u00AD]+[/–\-\u00AD]*\s*|\s+/g) ?? [];
  const lines: string[] = [];
  let line = "";
  const shown = (text: string) => text.trimEnd().replace(/\u00AD$/, "-").replace(/\u00AD/g, "");
  for (const piece of pieces) {
    if (line !== "" && shown(line + piece).length > chars) {
      lines.push(shown(line));
      line = piece;
    } else line += piece;
  }
  if (line !== "") lines.push(shown(line));
  return lines;
}
