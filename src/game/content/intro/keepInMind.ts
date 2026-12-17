/**
 * The "Keep in mind" refreshers on a lesson's intro screen (LessonPreview.tsx,
 * owner 4 Dec 2026: "here's a bit about how it works and what to keep in
 * mind: stereochemistry, electron withdrawing groups, resonance,
 * electronegativity, etc.").
 *
 * HAND-WRITTEN AND SMALL ON PURPOSE. Each entry is one background idea a
 * lesson leans on, with a one-line refresher shown when the student taps it.
 * Which lesson shows which entries is GENERATED (scripts/gen_lesson_intro.py
 * writes lessonIntro.generated.ts from each lesson's own content), so this is
 * the only place the wording lives. Every line here is general course
 * knowledge that Units 0 to 2 already teach; no new chemistry, and no single
 * molecule's answer. Reviewed for accuracy 4 Dec 2026 (radical and
 * functional-groups added 5 Dec; stereochemistry
 * names syn and anti since 5 Dec r3, for the syn and anti lessons); a draft for the owner.
 *
 * Text rules (reports/gauntlet-nov19/TEXT-RULES.md): plain, short, no hype,
 * no em dashes. Keep every line under about 110 characters so it sits on two
 * lines at 390px.
 */

export interface KeepInMind {
  /** The chip's words. */
  readonly label: string;
  /** The one-line refresher shown when the chip is tapped. */
  readonly line: string;
}

export const KEEP_IN_MIND = {
  stereochemistry: {
    label: "Stereochemistry",
    line: "Wedges point toward you, dashes away. Syn means two groups on the same side; anti means opposite sides.",
  },
  "ewg-edg": {
    label: "Donating and withdrawing groups",
    line: "A donating group pushes electron density in; a withdrawing group pulls it out.",
  },
  resonance: {
    label: "Resonance",
    line: "When one drawing can't show where the electrons are, they are shared over several atoms. Sharing steadies a charge.",
  },
  electronegativity: {
    label: "Electronegativity",
    line: "How hard an atom pulls on shared electrons. F pulls hardest, then O, then N and Cl, then C.",
  },
  sterics: {
    label: "Sterics",
    line: "Bulky groups get in the way. A crowded carbon is harder for a nucleophile or base to reach.",
  },
  carbocation: {
    label: "Carbocation stability",
    line: "Alkyl groups and resonance steady a C⁺, so 3° beats 2° beats 1°.",
  },
  carbanion: {
    label: "Carbanion stability",
    line: "A negative charge on carbon is steadied by resonance and by s-character. Alkyl groups make it worse.",
  },
  acidity: {
    label: "Acidity and pKa",
    line: "Lower pKa means a stronger acid. An acid is stronger when the base it leaves behind holds its charge well.",
  },
  basicity: {
    label: "Basicity",
    line: "A base is stronger when its lone pair is free. Resonance or a nearby withdrawing group ties it up.",
  },
  "leaving-group": {
    label: "Leaving groups",
    line: "A group leaves well when it is a weak base on its own, like Br⁻, I⁻, water or a tosylate. OH⁻ leaves badly.",
  },
  nucleophile: {
    label: "Nucleophiles and electrophiles",
    line: "A nucleophile brings an electron pair. An electrophile has an electron-poor atom ready to take it.",
  },
  carbonyl: {
    label: "The C=O carbon",
    line: "Oxygen pulls the C=O electrons toward itself, so the carbon is electron-poor and nucleophiles attack it.",
  },
  aromaticity: {
    label: "Aromaticity",
    line: "A flat, fully conjugated ring with 4n+2 pi electrons is extra stable, so reactions tend to keep the ring intact.",
  },
  arrows: {
    label: "Curved arrows",
    line: "An arrow starts at an electron pair and ends where that pair goes: a new bond or a lone pair.",
  },
  "kinetic-thermo": {
    label: "Kinetic or thermodynamic",
    line: "Cold and short gives the product that forms fastest. Warm and long gives the most stable product.",
  },
  oxidation: {
    label: "Oxidation level",
    line: "More bonds from carbon to O, N or a halogen means more oxidized. More C–H bonds means more reduced.",
  },
  "acid-catalysis": {
    label: "Acid catalysis",
    line: "Adding H⁺ to an oxygen turns OH into a good leaving group and makes a C=O carbon more electron-poor.",
  },
  conjugation: {
    label: "Conjugation",
    line: "Alternating single and double bonds let p orbitals overlap, so electrons spread along the whole run.",
  },
  "sn2-e2": {
    label: "SN2 and E2",
    line: "SN2 is one step with attack from the back, fastest at CH₃ and 1° carbons. A strong, bulky base favours E2.",
  },
  radical: {
    label: "Radical stability",
    line: "A radical has one unpaired electron. Alkyl groups and resonance steady it, as they steady a C⁺.",
  },
  "functional-groups": {
    label: "Functional groups",
    line: "A functional group is the part that reacts, like OH, C=O or NH₂. The highest-ranked one names the molecule.",
  },
  symmetry: {
    label: "Symmetry",
    line: "Atoms that a mirror or rotation swaps are equivalent, so they give one signal, not two.",
  },
} as const satisfies Readonly<Record<string, KeepInMind>>;

export type KeepId = keyof typeof KEEP_IN_MIND;
