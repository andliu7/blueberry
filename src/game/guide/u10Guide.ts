/**
 * Unit 10's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 10 pool entry, and
 * `quote`, words copied exactly from it. test/guideU10.test.ts fails a quote
 * the source does not contain, and an idea whose source is not in its own
 * lesson. The `text`, `mistake` and `fix` lines are plain paraphrases.
 *
 * u10-basicity quotes its own pool (amine basicity, un-held 2026-10-24 per the
 * 23 Oct audit, top-25 #4), like every other lesson.
 * Side quests sit in the stage of the lesson they branch from. The drawings
 * are generated: u10Guide.figures.ts, by scripts/guide_u10.py. This file is
 * loaded only when a student opens the Unit 10 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U10_GUIDE_EXAMPLES } from "./u10Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Nitrogen lone pair",
    optional: false,
    checkpoint: "u10-quiz-a",
    lessons: [
      {
        node: "u10-basicity",
        ideas: [
          {
            text: "The order is alkyl amine above aryl amine above amide, because the more the lone pair is spread out, the weaker the base.",
            mark: "the more the lone pair is spread out, the weaker the base",
            source: "u10-bas-meet",
            quote: "Down the order alkyl amine, aryl amine, amide, the N lone pair is spread out more and more. A spread-out pair is less free to bond to H⁺, so each one is a weaker base than the one before.",
          },
          {
            text: "A ring on N spreads the lone pair out and alkyl groups do not, which is why aniline is the weak base of the three.",
            mark: "spreads the lone pair out",
            source: "u10-bas-weakest",
            quote: "Aniline is the weak base of the three. Its ring spreads the N lone pair out, which alkyl groups do not do.",
          },
          {
            text: "Amides are not basic at N because the C=O shares the N lone pair.",
            mark: "the C=O shares the N lone pair",
            source: "u10-bas-amide",
            quote: "Amides are not basic at N because the C=O shares the N lone pair.",
          },
          {
            text: "R-NH₃⁺ sits near pKa 10. A stronger amine base has a higher pKa for its conjugate acid, because it holds the proton more tightly.",
            mark: "a higher pKa for its conjugate acid",
            source: "u10-bas-pka",
            quote: "A stronger amine base has a higher pKa for its conjugate acid, because it holds the proton more tightly.",
          },
          {
            text: "With two N in one molecule, the one whose lone pair is not delocalized takes the proton first, because that pair is free to bond to H⁺.",
            source: "u10-bas-two",
            quote: "Look for the N whose lone pair is not delocalized. That pair is free to bond to H⁺, so in a molecule with two N it takes the proton first.",
          },
        ],
        example: { source: "u10-bas-meet", quote: "Its N carries only alkyl groups, which keeps the lone pair on N and fully available to a proton." },
      },
      {
        node: "u10-direct-alk",
        ideas: [
          {
            text: "Over alkylation happens because every amine product is another nucleophile.",
            mark: "every amine product is another nucleophile",
            source: "u10-da-why",
            quote: "Over alkylation happens because every amine product is another nucleophile.",
          },
          {
            text: "With excess R-X, direct alkylation of NH₃ runs all the way to the quaternary salt.",
            draw: "steps",
            source: "u10-da-meet",
            quote: "Every amine the reaction makes is still a nucleophile. With excess R-X, direct alkylation of NH₃ keeps going all the way to the quaternary salt.",
          },
          {
            text: "Count the N-H, then add one for the lone pair, because each N-H can be swapped for a carbon and the lone pair takes the last one.",
            source: "u10-da-once",
            quote: "Count the N-H, then add one for the lone pair, because each N-H can be swapped for a carbon and the lone pair takes the last one.",
          },
        ],
        example: { source: "u10-da-meet", quote: "Every amine the reaction makes is still a nucleophile. With excess R-X, direct alkylation of NH₃ keeps going all the way to the quaternary salt." },
      },
      {
        node: "u10-hofmann-e",
        ideas: [
          {
            text: "In a Hofmann elimination the less substituted alkene wins, because the bulky N(CH₃)₃⁺ leaves the end CH₃ as the easiest H to reach.",
            mark: "the less substituted alkene wins",
            source: "u10-he-meet",
            quote: "The bulky N(CH₃)₃⁺ leaves the end CH₃ as the easiest H to reach. In a Hofmann elimination the less substituted alkene wins.",
          },
          {
            text: "Step one turns the N into N(CH₃)₃⁺, so that it can leave later as neutral N(CH₃)₃.",
            draw: "leaves",
            mark: "N(CH₃)₃⁺",
            source: "u10-he-salt",
            quote: "Step one turns the N into N(CH₃)₃⁺. It is set up that way so that it can leave later as neutral N(CH₃)₃.",
          },
          {
            text: "A primary amine takes three CH₃, because one replaces each of its two N-H and the lone pair takes the third.",
            source: "u10-he-mei",
            quote: "A CH₃ replaces each of its two N-H, and the lone pair takes a third. So a primary amine takes three CH₃ in all.",
          },
        ],
        example: { source: "u10-he-meet", quote: "Hydroxide takes an H from the less hindered CH₃ end, because the bulky N(CH₃)₃⁺ group crowds the inside CH₂" },
      },
      {
        node: "u10-cope",
        ideas: [
          {
            text: "Heating the N-oxide gives an alkene and a hydroxylamine, because the O⁻ takes a β-H as the C-N bond breaks.",
            mark: "an alkene and a hydroxylamine",
            source: "u10-co-heat",
            quote: "As the C-N bond breaks, the O⁻ takes a β-H. Heating the N-oxide gives an alkene and a hydroxylamine.",
          },
          {
            text: "Step one of a Cope elimination is the N-oxide, because the O on N is the base that will take the β-H.",
            source: "u10-co-meet",
            quote: "The O on N is the base that will take the β-H later. Step one of a Cope elimination makes the N-oxide for that reason.",
          },
          {
            text: "Cope starts from a tertiary amine, because with no N-H the lone pair takes the O cleanly.",
            source: "u10-co-start",
            quote: "With no N-H, a tertiary amine's lone pair takes the O cleanly. A Cope starts from a tertiary amine.",
          },
        ],
        example: { source: "u10-co-heat", quote: "The O⁻ takes a β-H as the C-N bond breaks" },
      },
    ],
    mistakes: [
      {
        mistake: "Treating aniline as as basic as cyclohexanamine.",
        fix: "Aniline's lone pair is partly in the ring. Cyclohexanamine's stays on N, ready to take H⁺.",
        source: "u10-bas-weakest",
        quote: "Aniline is the weak base of the three.",
      },
      {
        mistake: "Making a primary amine by alkylating NH₃ directly.",
        fix: "It keeps reacting past the primary amine. Use Gabriel or azide.",
        source: "u10-da-why",
        quote: "Over alkylation happens because every amine product is another nucleophile.",
      },
      {
        mistake: "Picking the Zaitsev alkene in a Hofmann elimination.",
        fix: "Pick the C=C with fewer carbons on it. That is the Hofmann product.",
        source: "u10-he-tert",
        quote: "Hofmann elimination prefers the less substituted alkene.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Amine synthesis",
    optional: false,
    checkpoint: "u10-quiz-b",
    lessons: [
      {
        node: "u10-red-amination",
        ideas: [
          {
            text: "Reductive amination joins a C=O and an N-H, then reduces, so the C=O carbon ends with a new C-N single bond.",
            mark: "a new C-N single bond",
            source: "u10-ra-meet",
            quote: "First the C=O and the N-H join, then the reducing agent works on what they made. The old C=O carbon is left with a new C-N single bond, which is the bond to look for.",
          },
          {
            text: "NaBH₃CN reduces the iminium and leaves the C=O, which is why the amine and the carbonyl can share one pot.",
            draw: "iminium",
            mark: "leaves the C=O",
            source: "u10-ra-select",
            quote: "NaBH₃CN reduces the iminium but leaves the C=O alone. That means the amine and the carbonyl can go into one pot together.",
          },
          {
            text: "Each reductive amination adds one carbon group to N, so a secondary amine comes out tertiary.",
            source: "u10-ra-class",
            quote: "Each reductive amination adds one carbon group to N, so a secondary amine comes out tertiary.",
          },
        ],
        example: { source: "u10-ra-meet", quote: "The amine and ketone make an iminium, then NaBH₃CN delivers H to its carbon." },
      },
      {
        node: "u10-amide-red",
        ideas: [
          {
            text: "An amide loses its O and keeps its N, which is why LiAlH₄ turns C(=O)N into CH₂N.",
            mark: "C(=O)N into CH₂N",
            source: "u10-ar-meet",
            quote: "LiAlH₄ takes the O off an amide and leaves the N where it is. C(=O)N becomes CH₂N.",
          },
          {
            text: "The carbons and the N substitution stay the same. Only the C=O becomes CH₂, because the O is the one atom that leaves.",
            mark: "Only the C=O becomes CH₂",
            source: "u10-ar-keep",
            quote: "The carbons and the N substitution stay the same. Only the C=O becomes CH₂, because the O is the one atom that leaves.",
          },
          {
            text: "The C-N bond that holds the ring shut is never cut, which is why a cyclic amide gives a cyclic amine.",
            draw: "ring",
            source: "u10-ar-lactam",
            quote: "LiAlH₄ never cuts the C-N bond that holds the ring shut. So a cyclic amide comes out as a cyclic amine.",
          },
        ],
        example: { source: "u10-ar-2deg", quote: "LiAlH₄ turns the C=O into CH₂ and leaves the N with every group it had. So a secondary amide comes out as a secondary amine." },
      },
      {
        node: "u10-nitrile-red",
        ideas: [
          {
            text: "NaCN then LiAlH₄ adds one carbon and ends the chain in CH₂NH₂, because the cyanide carbon becomes the CH₂.",
            mark: "adds one carbon",
            source: "u10-nr-route",
            quote: "NaCN puts a C≡N on the chain, and LiAlH₄ turns it into CH₂NH₂. That CH₂ was the cyanide carbon, so the chain grows by one.",
          },
          {
            text: "R-C≡N with LiAlH₄ gives R-CH₂-NH₂, because the nitrile carbon takes two hydrides and keeps its N.",
            draw: "nitrile",
            source: "u10-nr-meet",
            quote: "LiAlH₄ gives the nitrile carbon two hydrides. It keeps its N, which is how R-C≡N becomes R-CH₂-NH₂.",
          },
          {
            text: "Nitrile reduction is a clean primary amine route, because the N has one carbon and never gains another.",
            source: "u10-nr-class",
            quote: "In nitrile reduction the N starts with one carbon and never gains another, which is how the route gives a clean primary amine.",
          },
        ],
        example: { source: "u10-nr-route", quote: "Reducing that C≡N gives CH₂NH₂, so four carbons become five." },
      },
      {
        node: "u10-gabriel",
        ideas: [
          {
            text: "A Gabriel synthesis gives one clean primary amine, since the N can be alkylated only once.",
            draw: "anion",
            mark: "one clean primary amine",
            source: "u10-gb-class",
            quote: "A Gabriel synthesis gives one clean primary amine, since the N can be alkylated only once.",
          },
          {
            text: "Gabriel swaps Br for NH₂ and adds no carbon, so the bromide has the amine's skeleton.",
            source: "u10-gb-retro",
            quote: "Gabriel swaps Br for NH₂ and adds no carbon, which means the bromide has the same skeleton as the amine.",
          },
          {
            text: "It works through SN2, so it wants a primary halide.",
            source: "u10-gb-halide",
            quote: "Gabriel works through SN2, so it wants a primary halide.",
          },
        ],
        example: { source: "u10-gb-free", quote: "The phthalimide N only ever held one alkyl group. Step two sets it free as a primary amine, so nothing over alkylated comes with it." },
      },
      {
        node: "u10-azide",
        ideas: [
          {
            text: "The azide route keeps the carbon count, because azide brings only N.",
            mark: "keeps the carbon count",
            source: "u10-az-count",
            quote: "The azide route keeps the carbon count, because azide brings only N.",
          },
          {
            text: "R-N₃ reduces to R-NH₂, because the N on carbon stays and the other two leave as N₂.",
            source: "u10-az-red",
            quote: "On reduction the N bonded to carbon stays and the other two leave as N₂. What is left is R-NH₂.",
          },
          {
            text: "Azide gives one clean primary amine because the alkyl azide is not a nucleophile, so it cannot be alkylated again.",
            source: "u10-az-bn",
            quote: "Once formed, the alkyl azide is not a nucleophile, so it cannot be alkylated a second time. The azide route gives one clean primary amine.",
          },
        ],
        example: { source: "u10-az-red", quote: "The N bonded to carbon stays, gaining two H, while the other two N leave as N₂." },
      },
      {
        node: "u10-hofmann-r",
        ideas: [
          {
            text: "A Hofmann rearrangement turns R-C(=O)NH₂ into R-NH₂, one carbon shorter, because the carbonyl carbon is lost.",
            draw: "isocyanate",
            mark: "one carbon shorter",
            source: "u10-hr-meet",
            quote: "The carbonyl carbon is lost and R ends up bonded to N. R-C(=O)NH₂ becomes R-NH₂, one carbon shorter.",
          },
          {
            text: "The N needs its H to start, which means only a primary amide rearranges.",
            source: "u10-hr-cannot",
            quote: "The N needs its H to start, which means only a primary amide rearranges.",
          },
          {
            text: "Work back by adding one C(=O) between the carbon and the N, because that is the carbon the rearrangement removed.",
            mark: "one C(=O)",
            source: "u10-hr-retro",
            quote: "The rearrangement removed one carbon, the C(=O). So to work back, put a C(=O) between the carbon and the N.",
          },
        ],
        example: { source: "u10-hr-meet", quote: "The carbonyl carbon is lost, so the ring ends up bonded straight to N." },
      },
      {
        node: "u10-curtius",
        ideas: [
          {
            text: "The acyl carbon leaves as CO₂, which is why a Curtius, like a Hofmann, ends one carbon shorter.",
            mark: "one carbon shorter",
            source: "u10-cu-count",
            quote: "The acyl carbon leaves as CO₂, which is why a Curtius, like a Hofmann, ends one carbon shorter.",
          },
          {
            text: "The acyl azide becomes an isocyanate because N₂ leaves on heating and the ring moves from C to N.",
            source: "u10-cu-iso",
            quote: "The acyl azide becomes an isocyanate because N₂ leaves on heating and the ring moves from C to N.",
          },
          {
            text: "Water on R-N=C=O gives R-NH₂ and CO₂, because the carbon between N and O leaves as the CO₂.",
            draw: "water",
            source: "u10-cu-water",
            quote: "The carbon between N and O is the one that leaves, as CO₂. Water turns R-N=C=O into R-NH₂ and CO₂.",
          },
        ],
        example: { source: "u10-cu-iso", quote: "As N₂ leaves, the ring moves onto N. The C=O carbon is now in N=C=O." },
      },
    ],
    mistakes: [
      {
        mistake: "Adding a carbon in the Gabriel or azide route.",
        fix: "The bromide and the amine have the same carbons. Only cyanide brings an extra one.",
        source: "u10-gb-retro",
        quote: "Gabriel swaps Br for NH₂ and adds no carbon, which means the bromide has the same skeleton as the amine.",
      },
      {
        mistake: "Expecting a Gabriel synthesis to give a secondary amine.",
        fix: "The phthalimide N takes one alkyl group only, so it gives a primary amine.",
        source: "u10-gb-class",
        quote: "A Gabriel synthesis gives one clean primary amine, since the N can be alkylated only once.",
      },
      {
        mistake: "Keeping the C=O carbon in a Hofmann rearrangement.",
        fix: "Leave it out. It goes off as CO₂.",
        source: "u10-hr-count",
        quote: "A Hofmann rearrangement loses the C=O carbon, so the amine has one carbon fewer than the amide.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Aniline and diazonium salts",
    optional: false,
    checkpoint: "u10-quiz-c",
    lessons: [
      {
        node: "u10-nitro-red",
        ideas: [
          {
            text: "Nitration puts the N on the ring in the first place, which is why reducing Ar-NO₂ to Ar-NH₂ is the standard way to an aryl amine.",
            mark: "the standard way to an aryl amine",
            source: "u10-no-meet",
            quote: "Nitration is what puts an N on the ring in the first place. Reducing that Ar-NO₂ to Ar-NH₂ is the standard way to an aryl amine.",
          },
          {
            text: "One reduction flips a meta director into an ortho/para director, because NO₂ pulls electrons out of the ring and NH₂ pushes its lone pair in.",
            source: "u10-no-director",
            quote: "NO₂ pulls electrons out of the ring and NH₂ pushes its lone pair in. So one reduction turns a meta director into an ortho/para director.",
          },
          {
            text: "Metal and acid are selective for Ar-NO₂, so a CO₂H on the same ring comes through unchanged.",
            draw: "acid",
            source: "u10-no-acid",
            quote: "Metal and acid are selective for Ar-NO₂. So a CO₂H on the same ring comes through unchanged.",
          },
        ],
        example: { source: "u10-no-meet", quote: "Both O atoms leave while the N gains two H. The ring stays aromatic." },
      },
      {
        node: "u10-acyl-protect",
        ideas: [
          {
            text: "Protection works because the C=O shares the lone pair. It is still on N, so NHAc directs the same way as NH₂.",
            mark: "the C=O shares the lone pair",
            source: "u10-ap-why",
            quote: "Protection works because the C=O shares the lone pair. It is still on N, so NHAc directs the same way as NH₂.",
          },
          {
            text: "Free aniline is too activated to stop at one Br, because the NH₂ lone pair pushes straight into the ring.",
            draw: "three",
            source: "u10-ap-over",
            quote: "Free aniline will not stop at one Br. Its NH₂ pushes its lone pair straight into the ring, which leaves the ring too activated to stop.",
          },
          {
            text: "Protected aniline brominates once, para, because sharing the lone pair with the C=O calms the ring.",
            source: "u10-ap-para",
            quote: "Sharing the N lone pair with the C=O calms the ring down, so protected aniline brominates once, para.",
          },
          {
            text: "Protect the N, run the reaction, then take the protecting group off, so the ring reacts once and the NH₂ comes back at the end.",
            draw: "off",
            source: "u10-ap-route",
            quote: "Protect the N, run the reaction, then take the protecting group off, so the ring reacts once and the NH₂ comes back at the end.",
          },
        ],
        example: { source: "u10-ap-para", quote: "Sharing the N lone pair with the C=O calms the ring down, so protected aniline brominates once, para." },
      },
      {
        node: "u10-diazonium",
        ideas: [
          {
            text: "Ar-NH₂ with NaNO₂ and HCl at 0 to 5 °C gives Ar-N₂⁺. The cold matters because the salt falls apart when warm.",
            draw: "phenol",
            mark: "at 0 to 5 °C",
            source: "u10-dz-meet",
            quote: "Ar-NH₂ with NaNO₂ and HCl at 0 to 5 °C gives Ar-N₂⁺.",
          },
          {
            text: "Only a primary aryl amine gives a usable diazonium salt, because reaching N≡N⁺ takes two N-H and an alkyl diazonium ion loses N₂ almost at once.",
            source: "u10-dz-which",
            quote: "Reaching N≡N⁺ takes two N-H, so the amine has to be primary. It also has to sit on an aromatic ring. An alkyl diazonium ion, like the one cyclohexanamine would give, loses N₂ almost at once, while the aryl salt lasts long enough to use.",
          },
          {
            text: "Ar-N₂⁺ swaps N₂ for a new group, because N₂ is so stable that it leaves easily.",
            source: "u10-dz-leaves",
            quote: "N₂ is so stable that it leaves easily. That lets Ar-N₂⁺ swap it for a new group.",
          },
        ],
        example: { source: "u10-dz-meet", quote: "The NH₂ becomes N≡N⁺ on the same ring carbon, which is the diazonium ion." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting free aniline to stop at one bromine.",
        fix: "It is too activated, so protect it as the amide first.",
        source: "u10-ap-over",
        quote: "Free aniline will not stop at one Br. Its NH₂ pushes its lone pair straight into the ring, which leaves the ring too activated to stop.",
      },
      {
        mistake: "Making a diazonium salt from a secondary aryl amine.",
        fix: "Check for NH₂ first. One N-H is not enough to reach N≡N⁺.",
        source: "u10-dz-which",
        quote: "Reaching N≡N⁺ takes two N-H, so the amine has to be primary. It also has to sit on an aromatic ring. An alkyl diazonium ion, like the one cyclohexanamine would give, loses N₂ almost at once, while the aryl salt lasts long enough to use.",
      },
      {
        mistake: "Letting the diazonium salt warm up.",
        fix: "Warm, in water, it turns into the phenol, so keep it at 0 to 5 °C.",
        source: "u10-dz-warm",
        quote: "Keep it cold. A warm diazonium salt in water turns into the phenol, so the salt is kept at 0 to 5 °C.",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Diazonium reactions and routes",
    optional: false,
    checkpoint: "u10-quiz-d",
    lessons: [
      {
        node: "u10-diazo-sub",
        ideas: [
          {
            text: "Copper brings in Cl, Br or CN. KI brings in I, HBF₄ with heat gives F, and H₃PO₂ gives H.",
            draw: "more",
            mark: "Copper",
            source: "u10-ds-match",
            quote: "Copper brings in Cl, Br or CN. KI brings in I, HBF₄ with heat gives F, and H₃PO₂ gives H.",
          },
          {
            text: "H₃PO₂ deletes the group, so an NH₂ can be used as a temporary director and then removed.",
            mark: "a temporary director",
            source: "u10-ds-h",
            quote: "H₃PO₂ deletes the group outright. That means an NH₂ can do a job as a temporary director and then be taken off.",
          },
          {
            text: "Warm water on Ar-N₂⁺ gives a phenol, because once N₂ has left water is the nucleophile on hand.",
            draw: "phenol",
            source: "u10-ds-oh",
            quote: "Once N₂ has left, water is the nucleophile on hand. Warm water on Ar-N₂⁺ gives a phenol.",
          },
        ],
        example: { source: "u10-ds-match", quote: "Copper brings in Cl, Br or CN. KI brings in I, HBF₄ with heat gives F, and H₃PO₂ gives H." },
      },
      {
        node: "u10-azo",
        ideas: [
          {
            text: "In azo coupling Ar-N₂⁺ is the electrophile. It bonds para to the activating group because para is less crowded than ortho.",
            mark: "para to the activating group",
            source: "u10-az2-meet",
            quote: "In azo coupling Ar-N₂⁺ is the electrophile. It bonds para to the activating group because para is less crowded than ortho.",
          },
          {
            text: "The partner needs OH or NR₂ on the ring, because Ar-N₂⁺ is a weak electrophile and only a strongly activated ring attacks it.",
            source: "u10-az2-partner",
            quote: "Ar-N₂⁺ is a weak electrophile, and only a strongly activated ring will attack it. The partner needs OH or NR₂ on its ring.",
          },
          {
            text: "With para taken, coupling goes ortho, since OH directs to both and ortho is the one left.",
            draw: "ortho",
            mark: "coupling goes ortho",
            source: "u10-az2-blocked",
            quote: "OH directs to both ortho and para. With para taken, ortho is the one left, so that is where coupling goes.",
          },
        ],
        example: { source: "u10-az2-meet", quote: "The N=N link joins two rings, which makes an azo dye." },
      },
      {
        node: "u10-diazo-route",
        ideas: [
          {
            text: "An ortho/para director cannot put a group meta to itself, so EAS on toluene alone cannot reach a group meta to CH₃.",
            mark: "cannot put a group meta to itself",
            source: "u10-dr-meet",
            quote: "An ortho/para director cannot put a group meta to itself.",
          },
          {
            text: "The NH₂ is borrowed: it is the strongest ortho/para director on the ring, so it places the next group, then leaves as N₂.",
            draw: "steer",
            source: "u10-dr-why",
            quote: "The NH₂ is borrowed. It is the strongest ortho/para director on the ring, so it decides where the next group goes, and it can then leave as N₂.",
          },
          {
            text: "The N has to steer the Br in before it leaves, so diazotize last.",
            source: "u10-dr-early",
            quote: "The borrowed N has to steer the Br in before it leaves.",
          },
        ],
        example: { source: "u10-dr-off", quote: "To delete a borrowed N, use H₃PO₂." },
      },
      {
        node: "u10-retro",
        ideas: [
          {
            text: "Count the carbons first. One more than the start means the nitrile route, because C≡N brings its own carbon.",
            mark: "Count the carbons first",
            source: "u10-re-count",
            quote: "One carbon more than the start means the nitrile route, because C≡N brings its own carbon.",
          },
          {
            text: "One carbon fewer than the amide points to the Hofmann rearrangement, the one route that removes a carbon.",
            source: "u10-re-fewer",
            quote: "One carbon fewer than the amide points to the Hofmann rearrangement, the one route that removes a carbon.",
          },
          {
            text: "Gabriel and azide make primary amines only. A secondary or tertiary amine needs reductive amination or amide reduction.",
            source: "u10-re-class",
            quote: "Gabriel and azide make primary amines only. A secondary or tertiary amine needs reductive amination or amide reduction.",
          },
          {
            text: "For a clean primary amine from R-X, avoid NH₃, because every amine it makes reacts again.",
            source: "u10-re-meet",
            quote: "For a clean primary amine from R-X, avoid NH₃.",
          },
        ],
        example: { source: "u10-re-several", quote: "There is often more than one right route." },
      },
    ],
    mistakes: [
      {
        mistake: "Leaving the N on the ring after H₃PO₂.",
        fix: "H₃PO₂ replaces N₂ with H, which deletes the group.",
        source: "u10-ds-h",
        quote: "H₃PO₂ deletes the group outright. That means an NH₂ can do a job as a temporary director and then be taken off.",
      },
      {
        mistake: "Coupling a diazonium salt onto plain benzene.",
        fix: "Benzene is too weak a partner. Use a phenol or an aryl amine.",
        source: "u10-az2-partner",
        quote: "Ar-N₂⁺ is a weak electrophile, and only a strongly activated ring will attack it. The partner needs OH or NR₂ on its ring.",
      },
      {
        mistake: "Diazotizing the borrowed NH₂ before the new group goes on.",
        fix: "The N has to steer the group in first, then leave.",
        source: "u10-dr-early",
        quote: "The borrowed N has to steer the Br in before it leaves.",
      },
      {
        mistake: "Planning a Gabriel or azide route to a secondary amine.",
        fix: "Neither can put a second carbon on N. Use reductive amination or amide reduction.",
        source: "u10-re-class",
        quote: "Gabriel and azide make primary amines only.",
      },
    ],
  },
];

export const U10_GUIDE: UnitGuide = {
  unitId: "u10",
  intro:
    "This unit is about amines: how fast they attack and the clean ways to make them. It ends with aryl amines and the diazonium salts that turn an NH₂ into almost anything.",
  stages: STAGES,
  examples: U10_GUIDE_EXAMPLES,
  placeholder: true,
};
