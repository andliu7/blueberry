/**
 * Unit 4's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 4 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU4.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases of
 * those quotes, nothing more.
 *
 * Side quests sit in the stage of the lesson they branch from, so a student
 * meets them beside it. Since 30 Nov (UNIT-4-PLAN) Stage B holds benzyne, now
 * on the main line, with its two side quests (isotope, and Dow, moved there
 * from Stage A) and the two lessons built on it (regio, route choice), and
 * Stage C uses it all: predict, plan, push arrows. Each stage ends on its quiz
 * (u4-quiz-a, -b, -c). The drawings are generated:
 * u4Guide.figures.ts, by scripts/guide_u4.py. This file is loaded only when a
 * student opens the Unit 4 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U4_GUIDE_EXAMPLES } from "./u4Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Addition, then elimination",
    optional: false,
    checkpoint: "u4-quiz-a",
    lessons: [
      {
        node: "u4-snar",
        ideas: [
          {
            text: "SNAr swaps the halogen for the nucleophile at the same carbon. Nitro groups ortho and para to it make that possible, because they hold the negative charge while the nucleophile adds.",
            mark: "at the same carbon",
            source: "u4-snar-meet",
            quote: "SNAr swaps the halogen for the nucleophile at the same carbon. The nitro groups ortho and para to it make the swap possible, because they hold the negative charge while the nucleophile adds.",
          },
          {
            text: "SNAr is addition, then elimination: the nucleophile bonds to the ring first, and the halide leaves in a second step.",
            mark: "addition, then elimination",
            source: "u4-snar-meet-steps",
            quote: "SNAr is addition, then elimination. The nucleophile bonds to the ring first, and the halide leaves in a second step.",
          },
          {
            text: "SN2 cannot happen here, because the ring sits behind the C-Cl carbon.",
            source: "u4-snar-why-not-sn2",
            quote: "SN2 needs the back of the C-Cl carbon, and here the ring is in the way.",
          },
          {
            text: "Amines do SNAr too, so N bonds where the halogen was, while the nitro group stays to stabilise the intermediate.",
            mark: "N bonds where the halogen was",
            source: "u4-snar-amine",
            quote: "Amines do SNAr too, so N bonds where F was, and the nitro group stays to stabilise the intermediate.",
          },
        ],
        example: { source: "u4-snar-meet", quote: "SNAr swaps the halogen for the nucleophile at the same carbon." },
      },
      {
        node: "u4-meisenheimer",
        ideas: [
          {
            text: "The Meisenheimer complex has the nucleophile and the leaving group on one sp³ carbon, because methoxide adds before chloride leaves. Until then the ring carries a delocalised minus charge.",
            mark: "on one sp³ carbon",
            source: "u4-meis-meet",
            quote: "The Meisenheimer complex has the nucleophile and the leaving group on one sp³ carbon, because methoxide adds before chloride leaves. Until then the ring carries a delocalised minus charge.",
          },
          {
            text: "The charge sits ortho and para to where the nucleophile added, so an acceptor has to be ortho or para to help.",
            source: "u4-meis-sites",
            quote: "the charge sits ortho and para to where the nucleophile added, so an acceptor has to be ortho or para to help.",
          },
          {
            text: "The nitro group stabilises the complex by taking the charge onto oxygen, which holds a minus well. That form is the one to draw on an exam.",
            mark: "onto oxygen",
            source: "u4-meis-oxygen",
            quote: "The nitro group stabilises the complex by taking the charge onto oxygen, which holds a minus well. That form is the one to draw on an exam.",
          },
          {
            text: "Addition costs the ring its aromaticity, which is why SNAr needs a strong acceptor.",
            source: "u4-meis-aromatic",
            quote: "Addition costs the ring its aromaticity, which is why SNAr needs a strong acceptor to stabilise what forms.",
          },
        ],
        example: { source: "u4-meis-meet", quote: "Methoxide bonds to the carbon that holds Cl." },
      },
      {
        node: "u4-activation",
        ideas: [
          {
            text: "The ring needs an electron acceptor ortho or para to the leaving group, because the adding nucleophile puts a negative charge on the ring.",
            mark: "an electron acceptor ortho or para to the leaving group",
            source: "u4-snar-which",
            quote: "SNAr needs an electron acceptor ortho or para to the leaving group, because the adding nucleophile puts a negative charge on the ring.",
          },
          {
            text: "An acceptor is a group whose first atom has a multiple bond to O or N, like NO₂, so it can take the pair onto that atom.",
            mark: "a multiple bond to O or N",
            source: "u4-act-meet",
            quote: "An acceptor is a group whose first atom has a multiple bond to O or N, like NO₂.",
          },
          {
            text: "A meta acceptor does not help, because the charge never reaches its carbon.",
            source: "u4-snar-meta-out",
            quote: "A meta one does not, because the charge never reaches its carbon.",
          },
        ],
        example: { source: "u4-snar-two-cl", quote: "Only the Cl ortho or para to NO₂ gets swapped" },
      },
      {
        node: "u4-lg-order",
        ideas: [
          {
            text: "The slow step is addition, so the most electronegative halogen wins and the order is F > Cl > Br > I.",
            mark: "F > Cl > Br > I",
            source: "u4-lg-fastest",
            quote: "In SNAr the slow step is addition, so the most electronegative halogen wins and the order is F > Cl > Br > I.",
          },
          {
            text: "The SNAr order runs F > Cl > Br > I, the reverse of SN2, because addition is the slow step.",
            mark: "the reverse of SN2",
            source: "u4-lg-slowest",
            quote: "The SNAr order runs F > Cl > Br > I, the reverse of SN2. Addition is the slow step, so the halogen that makes its carbon most electron poor reacts fastest.",
          },
          {
            text: "Check activation before the halogen order. In 1-bromo-4-fluoro-2-nitrobenzene, Br reacts because it sits ortho to NO₂, which can take the charge.",
            mark: "Check activation before the halogen order",
            source: "u4-lg-bromo-fluoro",
            quote: "Check activation before the halogen order. Br reacts here because it sits ortho to NO₂, which can take the charge.",
          },
          {
            text: "With activation equal, the halogen order decides, and F goes first because it makes its carbon more electron poor.",
            mark: "F goes first",
            source: "u4-lg-mixed",
            quote: "Activation is equal, so the halogen order decides. F goes first because it makes its carbon the more electron poor of the two.",
          },
        ],
        example: { source: "u4-lg-bromo-fluoro", quote: "Br is ortho to NO₂, which activates its carbon. F, meta to NO₂, gets no such help." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting a meta nitro group to activate the halogen.",
        fix: "Only ortho and para acceptors take the charge, so a meta nitro group gives no oxygen form.",
        source: "u4-meis-meta",
        quote: "A meta acceptor gives no oxygen form, so the anion is barely stabilised and the reaction does not go.",
      },
      {
        mistake: "Using the SN2 leaving group order, with iodide fastest.",
        fix: "In SNAr fluoride is fastest, because addition is the slow step.",
        source: "u4-lg-why",
        quote: "Leaving-group ability barely matters in SNAr because the slow step is addition, and F speeds that up.",
      },
      {
        mistake: "Replacing a halogen that has no acceptor ortho or para to it.",
        fix: "Read each halogen's relation to the acceptor first, because only a halogen ortho or para to it gets swapped.",
        source: "u4-snar-two-cl",
        quote: "Read each halogen's relation to the acceptor. Only the Cl ortho or para to NO₂ gets swapped, because only its intermediate can push the charge onto the nitro oxygens.",
      },
      {
        mistake: "Moving the new group to a different carbon.",
        fix: "SNAr keeps the pattern, because the new group takes the halogen's carbon.",
        source: "u4-snar-oh",
        quote: "SNAr keeps the substitution pattern, because the new group takes the halogen's carbon.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Benzyne, and choosing the route",
    optional: false,
    checkpoint: "u4-quiz-b",
    lessons: [
      {
        node: "u4-benzyne",
        ideas: [
          {
            text: "Without an acceptor there is no SNAr, so a very strong base goes the benzyne way. It eliminates HCl, then the aryne adds NH₂⁻ and H.",
            mark: "the benzyne way",
            source: "u4-bz-meet",
            quote: "Without an acceptor there is no SNAr, so a very strong base goes the benzyne way. It eliminates HCl first, then the aryne adds NH₂⁻ and H.",
          },
          {
            text: "The aryne's two carbons are the old C-Cl carbon and the ortho carbon that lost its H, because the base takes an H next to Cl and chloride leaves from its neighbour.",
            mark: "the ortho carbon that lost its H",
            source: "u4-bz-aryne",
            quote: "The aryne's two carbons are the old C-Cl carbon and the ortho carbon that lost its H, because the base takes an H next to Cl and chloride leaves from its neighbour.",
          },
          {
            text: "It takes a base strong enough to pull a ring H. Amide is, and methoxide is not.",
            source: "u4-bz-why-base",
            quote: "Benzyne needs a base strong enough to take an H off the ring.",
          },
          {
            text: "With no H ortho to the halogen there is no benzyne, because the elimination starts by removing that H.",
            mark: "no benzyne",
            source: "u4-bz-no-h",
            quote: "Benzyne needs an H ortho to the halogen, because the elimination starts by removing it. Block both ortho spots and the reaction stops.",
          },
        ],
        example: { source: "u4-bz-pct", quote: "NH₂⁻ can add to either end of the aryne, at the old C-Cl carbon (para to CH₃) or the one next to it (meta)." },
      },
      {
        node: "u4-isotope",
        ideas: [
          {
            text: "Half the aniline has the label on C-N and half next to it, which is what a symmetric intermediate would give.",
            mark: "a symmetric intermediate",
            source: "u4-iso-meet",
            quote: "Half the aniline has the label on C-N and half has it next door, which is what a symmetric intermediate would give.",
          },
          {
            text: "The two ends of benzyne are the same, so the label splits 50:50.",
            source: "u4-iso-ratio",
            quote: "The two ends of benzyne are the same, which splits the label 50:50 between C1 and C2.",
          },
          {
            text: "A one-step swap keeps every carbon in place, so it gives one labelled product. Seeing two rules it out.",
            mark: "one labelled product",
            source: "u4-iso-direct",
            quote: "A one-step swap keeps every carbon in place, so it predicts one labelled product. Seeing two rules it out.",
          },
        ],
        example: {
          source: "u4-iso-meet",
          quote: "The aryne joins the labelled carbon to its neighbour. NH₂⁻ adds to either end, so the label lands on C-N or next to it.",
        },
      },
      {
        node: "u4-bz-regio",
        ideas: [
          {
            text: "Each H on a carbon next to the halogen can give its own aryne.",
            mark: "its own aryne",
            source: "u4-reg-meet",
            quote: "Each H on a carbon next to the halogen can give its own aryne.",
          },
          {
            text: "Benzyne gives a mixture because the new group can land on either carbon of the triple bond.",
            source: "u4-bz-pct",
            quote: "Benzyne gives a mixture because the new group can land on either carbon of the triple bond.",
          },
          {
            text: "Once the ring carries a group, the aryne's two ends are different carbons, so one aryne gives two products.",
            mark: "two ends are different carbons",
            source: "u4-reg-why-two-ends",
            quote: "Once the ring carries a group, the aryne's two ends are different carbons.",
          },
          {
            text: "These lessons ask which products form, not how much of each.",
            source: "u4-reg-anisole",
            quote: "This lesson asks which products form, not how much of each.",
          },
        ],
        example: { source: "u4-bz-oct", quote: "Only one carbon beside C-Cl has an H, so only one aryne forms." },
      },
      {
        node: "u4-dow",
        ideas: [
          {
            text: "Hot NaOH turns chlorobenzene into phenol in the Dow process, once acid works it up. There is no acceptor for SNAr, so it goes through benzyne. Amide pulls the ring H at -33 °C; hydroxide only manages it at 340 °C under pressure.",
            mark: "phenol",
            source: "u4-dow-meet",
            quote: "The 340 °C and the pressure are what let hydroxide pull the ring H, a job amide does at -33 °C.",
          },
          {
            text: "With no acceptor, hot hydroxide goes through benzyne, so two isomers form.",
            source: "u4-dow-pbt",
            quote: "Hot hydroxide on an unactivated aryl halide goes through benzyne, so two isomers form.",
          },
          {
            text: "Add an acceptor and the mechanism switches to SNAr, which gives one product because the OH takes the halogen's own carbon.",
            mark: "switches to SNAr",
            source: "u4-dow-single",
            quote: "An acceptor switches the mechanism to SNAr, which gives one product because the OH takes the halogen's own carbon.",
          },
        ],
        example: { source: "u4-dow-pbt", quote: "The mixture comes from the aryne, which spans the old C-Br carbon and its neighbour. OH⁻ adds to either end." },
      },
      {
        node: "u4-route",
        ideas: [
          {
            text: "Look for an acceptor ortho or para to the halogen first. If there is one, the route is SNAr.",
            mark: "Look for an acceptor ortho or para to the halogen first",
            source: "u4-route-meet",
            quote: "Look for an acceptor ortho or para to the halogen first.",
          },
          {
            text: "With an acceptor, SNAr runs even with methoxide. Without one, only a very strong base and an H beside the halogen give benzyne.",
            source: "u4-route-why",
            quote: "With one, SNAr runs even with methoxide. Without one, only a very strong base and an H beside the halogen give benzyne, and otherwise nothing happens.",
          },
          {
            text: "A strong nucleophile is not enough on its own.",
            mark: "not enough on its own",
            source: "u4-route-trap",
            quote: "A strong nucleophile is not enough on its own.",
          },
        ],
        example: { source: "u4-route-why", quote: "The acceptor decides first." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting methoxide to make benzyne from plain chlorobenzene.",
        fix: "Methoxide is far too weak a base to make benzyne, so with no acceptor either, nothing happens.",
        source: "u4-bz-vs-snar",
        quote: "Methoxide is also far too weak a base to pull a ring H and make benzyne.",
      },
      {
        mistake: "Drawing only the product with the new group where the halogen was.",
        fix: "NH₂ adds to each end of the aryne, so the product with NH₂ beside the old C-Cl carbon forms too.",
        source: "u4-bz-oct",
        quote: "NH₂ adds to each end of it, giving 2- and 3-methylaniline.",
      },
      {
        mistake: "Swapping a halogen with a strong nucleophile when the ring has no acceptor.",
        fix: "Without an o/p acceptor and a base strong enough for benzyne, nothing happens.",
        source: "u4-route-trap",
        quote: "With no o/p acceptor and no base strong enough for benzyne, the aryl chloride stays as it is.",
      },
      {
        mistake: "Forgetting the second aryne when both ortho carbons carry an H.",
        fix: "Each ortho C-H gives its own aryne, so draw both, then add to both ends of each.",
        source: "u4-bz-mct-count",
        quote: "Each of the two ortho C-H gives its own aryne with two ends.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Predict, plan, push arrows",
    optional: false,
    checkpoint: "u4-quiz-c",
    lessons: [
      {
        node: "u4-predict",
        ideas: [
          {
            text: "Compare start and product. Whatever is missing left, and whatever is new came from the reagent.",
            mark: "Whatever is missing left",
            source: "u4-pred-meet",
            quote: "Whatever is missing left, and whatever is new came from the reagent.",
          },
          {
            text: "Read the reagent first. An electrophile replaces a ring H by EAS, and a nucleophile replaces an activated halogen by SNAr.",
            source: "u4-pred-why",
            quote: "An electrophile (E⁺) replaces a ring H by EAS, and a nucleophile replaces an activated halogen by SNAr.",
          },
          {
            text: "Working backwards, the new group sits where an activated halogen was.",
            mark: "where an activated halogen was",
            source: "u4-pred-sm",
            quote: "The new group sits where an activated halogen was",
          },
        ],
        example: { source: "u4-pred-why", quote: "The same ring can do either." },
      },
      {
        node: "u4-synthesis",
        ideas: [
          {
            text: "Put on first the group that sends the next one where SNAr needs it.",
            mark: "Put on first",
            source: "u4-syn-order",
            quote: "Put on first the group that sends the next one where SNAr needs it.",
          },
          {
            text: "Cl first directs NO₂ ortho or para. NO₂ first would direct Cl meta, and the swap would never run.",
            source: "u4-syn-why-order",
            quote: "only Cl first directs NO₂ there. NO₂ first would direct Cl meta.",
          },
          {
            text: "Nitrating chlorobenzene gives ortho and para isomers, which have to be separated.",
            source: "u4-syn-separate",
            quote: "Nitrating chlorobenzene gives ortho and para isomers, which have to be separated.",
          },
        ],
        example: { source: "u4-syn-meet", quote: "Read the last step backwards." },
      },
      {
        node: "u4-mechanism",
        ideas: [
          {
            text: "SNAr starts with an arrow from the nucleophile's lone pair to the carbon that holds the halogen.",
            mark: "the nucleophile's lone pair",
            source: "u4-mech-meet",
            quote: "with an arrow from the nucleophile's lone pair to the carbon that holds the halogen.",
          },
          {
            text: "Step 1 needs four arrows: the attack, two ring relays, and the N=O pair onto O.",
            source: "u4-mech-count",
            quote: "Step 1 needs four arrows: the attack, two ring relays, and the N=O pair onto O.",
          },
          {
            text: "Step 2 is step 1 run backwards, and the C-F pair leaves with fluoride.",
            mark: "step 1 run backwards",
            source: "u4-mech-restore",
            quote: "Step 2 is step 1 run backwards.",
          },
          {
            text: "SNAr adds then leaves. Benzyne leaves then adds.",
            source: "u4-mech-bz-order",
            quote: "SNAr adds then leaves, because the acceptor holds the charge while both groups are on the carbon.",
          },
        ],
        example: { source: "u4-mech-restore", quote: "The O⁻ pair returns, the ring's double bonds come back, and the C-F pair leaves with fluoride." },
      },
    ],
    mistakes: [
      {
        mistake: "Treating Br₂/FeBr₃ like a nucleophile and swapping the halogen.",
        fix: "An electrophile replaces a ring H. Only a nucleophile swaps an activated halogen.",
        source: "u4-pred-eas-or-snar",
        quote: "SNAr only happens with a nucleophile.",
      },
      {
        mistake: "Nitrating benzene first on the way to an SNAr target.",
        fix: "NO₂ first sends the halogen meta, where it can never be swapped.",
        source: "u4-syn-wrong-order",
        quote: "Nitrating first sends the Cl meta, and a meta acceptor cannot switch SNAr on",
      },
      {
        mistake: "Stopping step 1 with the charge on a ring carbon.",
        fix: "Keep pushing until the charge sits on the nitro oxygen.",
        source: "u4-mech-count",
        quote: "Stopping early leaves the charge on carbon, which misses the form the exam asks for.",
      },
      {
        mistake: "Thinking the C-F bond breaking sets the rate.",
        fix: "Addition is the slow step, which is why F beats I.",
        source: "u4-mech-which-slow",
        quote: "The slow step sets the rate. In SNAr that is the addition",
      },
    ],
  },
];

export const U4_GUIDE: UnitGuide = {
  unitId: "u4",
  intro:
    "How a nucleophile replaces a halogen on a benzene ring: addition then elimination when a nitro group sits ortho or para, and the benzyne route when a very strong base has no acceptor to help it. Read a stage before its lessons, or come back when one trips you up.",
  stages: STAGES,
  examples: U4_GUIDE_EXAMPLES,
  placeholder: true,
};
