/**
 * Regression on a real syllabus (Dec 1): Andrew's own Orgo II summer session,
 * 7/14 to 8/21, three 50-minute exams, numbered by McMurry chapters with the
 * professor's own twist (EAS filed under Ch 15, where McMurry has it in 16).
 * Before the fix it matched 89 topics and missed 30: spelling variants
 * ("Diekmann", "Hoffmann"), Greek letters typed as "a, b-", "o, m, p" lists,
 * a parenthetical that left "Kinetic" alone, name reactions with no alias,
 * and the "(50 minutes)" on each exam line read as a topic.
 *
 * Units, not lesson ids, are pinned for every line: lesson ids in Units 2 to 10
 * are still moving. The lesson spot checks only run for a lesson that is on the
 * map today.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { chapterEntry, detectBook } from "../syllabus/syllabusChapters";
import { accepted, isFlagged, matchLines, matchTopic } from "../syllabus/syllabusMatch";
import { parseSyllabus } from "../syllabus/syllabusParse";

const TEXT = readFileSync(new URL("./fixtures/syllabus/orgo2-summer-mcmurry.txt", import.meta.url), "utf8");
// Pasted in June, before the session: every date lands in the same year.
const JUNE = new Date(2026, 5, 1, 12);

/** Every topic line, in order: each topic as parsed, and the unit it must land in. */
const EXPECTED: readonly (readonly (readonly [string, string])[])[] = [
  [["Review of Acid-Base Chemistry", "u2"]],
  [["Review of IR", "u6"], ["NMR Spectroscopy", "u6"]],
  [["Chemistry of Alcohols", "u5"], ["Alcohols as Leaving Groups", "u5"], ["Dehydration Reactions", "u5"], ["Chemistry of Alcohols: Reactions with Hydrogen Halides", "u5"], ["Chemistry of Ethers", "u5"], ["Ethers as Leaving Groups", "u5"], ["Acid catalyzed cleavage", "u5"]],
  [["Chemistry of Alcohols", "u5"], ["Oxidation of Alcohols", "u5"], ["Epoxides", "u5"], ["Epoxides: Formation", "u5"], ["Epoxides: Reactions with Nucleophiles", "u5"], ["Grignard reagents", "u7"], ["Organolithium reagents", "u7"], ["Acid-Catalyzed Ring Opening", "u5"]],
  [["NBS", "u1"], ["Introduction to Conjugated Systems", "u1"], ["Electrophilic Addition to Conjugated Dienes", "u1"], ["Kinetic Control", "u1"], ["Thermodynamic Control", "u1"], ["Molecular Orbital theory", "u1"]],
  [["Electrophilic Addition to Conjugated Dienes", "u1"], ["Kinetic Control", "u1"], ["Thermodynamic Control", "u1"]],
  [["Diels Alder Reaction", "u1"]],
  [["Diels Alder Reaction", "u1"]],
  [["Acidity of phenol", "u2"], ["ortho-meta-para substituents", "u2"], ["Aromaticity", "u2"]],
  [["Acidity of Benzene", "u2"], ["Reactions of Benzene", "u2"], ["Electrophilic Aromatic Substitution", "u3"], ["EAS", "u3"], ["Halogenation", "u3"], ["Friedel-Crafts Alkylation", "u3"], ["Acylation", "u3"], ["Sulfonation", "u3"], ["Nitration", "u3"], ["Reactions of Benzene", "u2"], ["Nucleophilic Aromatic Substitution", "u4"]],
  [["Nomenclature of Carbonyl compounds", "u7"], ["Reactions of Aldehydes", "u7"], ["Ketones", "u7"], ["Nucleophilic addition", "u7"]],
  [["Reactions of Aldehydes", "u7"], ["Ketones", "u7"], ["Addition of Grignard", "u7"], ["Organolithium reagents", "u7"], ["Metal Hydride Reductions", "u7"]],
  [["Reactions of Aldehydes", "u7"], ["Ketones", "u7"], ["Acid-Base Catalyzed Formation of Acetals", "u7"], ["Formation of Imines", "u7"], ["Enamines", "u7"], ["Alkylation of Enamines", "u9"]],
  [["Reactions of Aldehydes", "u7"], ["Ketones", "u7"], ["Wittig Reaction", "u7"], ["Wolff-Kishner Reduction", "u7"]],
  [["Acidity of Carboxylic Acids", "u8"], ["Reactions of Carboxylic Acids", "u8"], ["Carbonation of Grignard Reagent", "u8"], ["Reduction by Lithium Aluminum Hydride", "u8"]],
  [["Reactions of Carboxylic acids", "u8"], ["Acid-Base", "u8"], ["Fischer Esterification", "u8"], ["Conversion to Acid Halides", "u8"], ["Decarboxylation", "u8"]],
  [["Reactivity of Carboxylic Acid Derivatives", "u8"], ["Reactions of Carboxylic Acid Derivatives", "u8"]],
  [["Hydrolysis of Carboxylic Acid Derivatives", "u8"]],
  [["Reactions of Carboxylic Acid Derivatives", "u8"], ["Nucleophilic Acyl Substitution of Carboxylic Acid Derivatives", "u8"]],
  [["Reactions of Carboxylic Acid Derivatives", "u8"], ["Grignard Reagents", "u7"], ["Organolithium reagents", "u7"], ["Gilman Reagents", "u8"], ["NaBH4", "u7"], ["LiAlH4", "u8"], ["DIBALH", "u8"]],
  [["alpha-Halogenation", "u9"], ["Enolate Anions", "u9"], ["Enamines", "u9"], ["Aldol", "u9"], ["Mixed Aldol", "u9"]],
  [["Alkylation of Enamines", "u9"], ["Claisen Condensations", "u9"], ["Diekmann Condensations", "u9"]],
  [["Acetoacetic Ester", "u9"], ["Malonic Ester Syntheses Conjugate Addition to alpha-beta-Unsaturated Carbonyl Compounds", "u9"], ["Michael Addition", "u9"]],
  [["Conjugate Addition to alpha-beta-Unsaturated Carbonyl Compounds", "u9"], ["Michael addition", "u9"], ["Robinson Annulation", "u9"]],
  [["Amines", "u10"], ["Alkylation of Amines", "u10"], ["Gabriel Synthesis", "u10"], ["Formation of Diazonium Salts", "u10"], ["Schiemann Reactions", "u10"], ["Sandmeyer Reactions", "u10"]],
  [["Amines", "u10"], ["Schiemann Reactions", "u10"], ["Sandmeyer Reactions", "u10"], ["Hoffmann Elimination", "u10"], ["Cope Elimination", "u10"]],
  [["Carbohydrates", "u13"], ["Oxidation by Periodic Acid", "u13"]],
  [["Carbohydrates", "u13"], ["Oxidation by Periodic Acid", "u13"]],
];

const nodeIds = new Set(PATHWAY_UNITS.flatMap((unit) => unit.nodes.map((node) => node.id)));

describe("the summer McMurry syllabus", () => {
  const lines = parseSyllabus(TEXT, JUNE);
  const rows = matchLines(lines, { book: "mcmurry" });

  it("reads the three exam lines as exams on their dates, with no topics", () => {
    const exams = lines.filter((line) => line.kind === "exam");
    expect(exams.map((line) => [line.date, line.title, line.topics])).toEqual([
      ["2026-07-27", "Exam 1", []],
      ["2026-08-11", "EXAM 2", []],
      ["2026-08-21", "EXAM 3", []],
    ]);
    expect(lines.filter((line) => /exam/i.test(line.raw)).every((line) => line.kind === "exam")).toBe(true);
  });

  it("splits every topic line as written and maps every topic to its unit", () => {
    const topicRows = rows.filter((row) => row.line.kind === "topic");
    expect(topicRows.length).toBe(EXPECTED.length);
    topicRows.forEach((row, i) => {
      const got = row.matches.map((match) => [match.topic, accepted(match)?.unitId ?? "FLAGGED"]);
      expect(got, row.line.raw).toEqual(EXPECTED[i]);
    });
  });

  it("flags nothing, so the student has nothing to map by hand", () => {
    const flagged = rows.flatMap((row) => row.matches.filter((match) => isFlagged(row, match)).map((match) => match.topic));
    expect(flagged).toEqual([]);
  });

  it("lands the named reactions on their lessons, where those lessons exist today", () => {
    const spots: readonly [string, string][] = [
      ["Diekmann Condensations", "u9-dieckmann"],
      ["Claisen Condensations", "u9-claisen"],
      ["Hoffmann Elimination", "u10-hofmann-e"],
      ["Schiemann Reactions", "u10-diazo-sub"],
      ["alpha-Halogenation", "u9-halo-base"],
      ["Mixed Aldol", "u9-crossed"],
      ["Alkylation of Enamines", "u9-stork"],
      ["Acetoacetic Ester", "u9-acetoacetic"],
      ["DIBALH", "u8-dibal"],
      ["Conversion to Acid Halides", "u8-to-acylcl"],
      ["Nomenclature of Carbonyl compounds", "u7-naming"],
      ["Acid catalyzed cleavage", "u5-cleavage"],
      ["Acid-Catalyzed Ring Opening", "u5-ep-acid"],
      ["Kinetic Control", "u1-kvt"],
      ["Oxidation by Periodic Acid", "u13-periodic"],
    ];
    const all = rows.flatMap((row) => row.matches);
    for (const [topic, nodeId] of spots) {
      if (!nodeIds.has(nodeId)) continue;
      const match = all.find((entry) => entry.topic === topic);
      expect(match, topic).toBeDefined();
      expect(accepted(match!)?.nodeId, topic).toBe(nodeId);
    }
  });

  it("with no book named in the paste, it maps all but the ties only a chapter can settle", () => {
    expect(detectBook(TEXT)).toBe("unknown");
    const plain = matchLines(lines);
    const flagged = plain.flatMap((row) => row.matches.filter((match) => isFlagged(row, match)).map((match) => match.topic));
    expect(flagged).toEqual([
      "Carbonation of Grignard Reagent",
      "Malonic Ester Syntheses Conjugate Addition to alpha-beta-Unsaturated Carbonyl Compounds",
      "Oxidation by Periodic Acid",
      "Oxidation by Periodic Acid",
    ]);
  });
});

describe("the general fixes behind it", () => {
  const topics = (text: string) => parseSyllabus(text, JUNE).flatMap((line) => line.topics);

  it("spells out Greek letters typed as letters, so their commas do not split", () => {
    expect(topics("9/1 Conjugate addition to a, b-unsaturated ketones")).toEqual(["Conjugate addition to alpha-beta-unsaturated ketones"]);
    expect(topics("9/1 a-Halogenation, α,β-unsaturated carbonyls")).toEqual(["alpha-Halogenation", "alpha-beta-unsaturated carbonyls"]);
  });

  it("reads an o, m, p list as one phrase", () => {
    expect(topics("9/1 Directing effects: o, m, p products")).toEqual(["Directing effects", "ortho-meta-para products"]);
    expect(topics("9/1 ortho, meta and para substituents")).toEqual(["ortho-meta-para substituents"]);
  });

  it("hands a shared head back across 'and', and leaves other pairs alone", () => {
    expect(topics("9/1 Claisen and Dieckmann Condensations")).toEqual(["Claisen Condensations", "Dieckmann Condensations"]);
    expect(topics("9/1 Diene addition (Kinetic and Thermodynamic Control)")).toEqual(["Diene addition", "Kinetic Control", "Thermodynamic Control"]);
    expect(topics("9/1 Formation of Imines and Enamines")).toEqual(["Formation of Imines", "Enamines"]);
    expect(topics("9/1 Aldol and Mixed Aldol")).toEqual(["Aldol", "Mixed Aldol"]);
    expect(topics("9/1 Friedel-Crafts Alkylation and Acylation")).toEqual(["Friedel-Crafts Alkylation", "Acylation"]);
  });

  it("drops an exam's length", () => {
    const [exam] = parseSyllabus("10/3 Midterm 2 (75 min)", JUNE);
    expect([exam!.kind, exam!.title, exam!.topics]).toEqual(["exam", "Midterm 2", []]);
  });

  it("evens out spelling variants and one-letter typos, without breaking Woodward-Hoffmann", () => {
    expect(matchTopic("Hoffman elimination").best?.unitId).toBe("u10");
    expect(matchTopic("Diekmann").best?.unitId).toBe("u9");
    expect(matchTopic("Sandmayer reaction").best?.unitId).toBe("u10");
    expect(matchTopic("Woodward-Hoffmann rules").best?.unitId).toBe("u12");
  });

  it("matches the same words in any order exactly", () => {
    expect(matchTopic("Acidity of phenol").best?.confidence).toBe(1);
  });
});

describe("chapters through the book", () => {
  it("has McMurry's Orgo II chapters as the brief listed them", () => {
    const units = (chapter: number) => chapterEntry("mcmurry", chapter)?.units[0];
    expect([2, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25].map(units)).toEqual(["u2", "u6", "u6", "u1", "u2", "u3", "u5", "u5", "u7", "u8", "u8", "u9", "u9", "u10", "u13"]);
    expect(chapterEntry("unknown", 18)).toBeNull();
  });

  it("maps a chapter-only line through the book, and flags it for an unknown book", () => {
    const lines = parseSyllabus("9/1 Ch 18\n9/3 Chapter 23", JUNE);
    const known = matchLines(lines, { book: "mcmurry" });
    expect(known.map((row) => [row.matches[0]!.bucket, accepted(row.matches[0]!)?.unitId])).toEqual([["medium", "u5"], ["medium", "u9"]]);
    expect(known.flatMap((row) => row.matches).every((match) => !isFlagged(known[0]!, match))).toBe(true);
    const unknown = matchLines(lines, { book: "unknown" });
    expect(unknown.map((row) => [row.matches[0]!.topic, row.matches[0]!.bucket])).toEqual([["Ch 18", "none"], ["Ch 23", "none"]]);
  });

  it("reads the book from the paste", () => {
    const lines = parseSyllabus("Textbook: McMurry, Organic Chemistry\n9/1 Ch 18", JUNE);
    expect(accepted(matchLines(lines).at(-1)!.matches[0]!)?.unitId).toBe("u5");
  });

  it("topic words win over a chapter that disagrees: EAS under Ch 15 is still Unit 3", () => {
    const [row] = matchLines(parseSyllabus("7/23 Chapter 15: Electrophilic Aromatic Substitution (EAS), Nitration", JUNE), { book: "mcmurry" });
    expect(row!.matches.map((match) => accepted(match)?.unitId)).toEqual(["u3", "u3", "u3"]);
  });

  it("when the words name lessons in more than one unit, the chapter picks the unit; with no chapter the usual home stays", () => {
    const unitOf = (topic: string, prefer: readonly string[] = []) => accepted(matchTopic(topic, prefer))?.unitId;
    expect([unitOf("Enamines"), unitOf("Enamines", ["u7"]), unitOf("Enamines", ["u9"])]).toEqual(["u7", "u7", "u9"]);
    expect([unitOf("Wolff-Kishner Reduction"), unitOf("Wolff-Kishner Reduction", ["u7"]), unitOf("Wolff-Kishner Reduction", ["u3", "u4"])]).toEqual(["u3", "u7", "u3"]);
    expect([unitOf("Acid-Base"), unitOf("Acid-Base", ["u8"])]).toEqual(["u2", "u8"]);
    expect(unitOf("Carbonation of Grignard Reagent", ["u8"])).toBe("u8");
    expect(unitOf("Conjugate addition", ["u9"])).toBe("u9");
    // A name only one unit teaches ignores the chapter.
    expect(unitOf("Electrophilic Aromatic Substitution", ["u2"])).toBe("u3");
    expect(unitOf("Alkylation of Enamines", ["u7"])).toBe("u9");
  });

  it("a chapter settles a near tie the words leave open", () => {
    expect(matchTopic("Claisen").bucket).toBe("low");
    const inCh22 = matchTopic("Claisen", ["u9"]);
    expect([inCh22.bucket === "low", inCh22.best?.unitId]).toEqual([false, "u9"]);
  });
});
