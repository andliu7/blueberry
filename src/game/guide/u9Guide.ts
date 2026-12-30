/**
 * Unit 9's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 9 pool entry or lesson question, and `quote`, words
 * copied exactly from its explanation or its correct option.
 * test/guideU9.test.ts fails a quote the source does not contain, and an idea
 * whose source is not in its own lesson. The `text`, `mistake` and `fix`
 * lines are plain paraphrases of those quotes, nothing more.
 *
 * The stages follow the unit's five sections (UNIT-9-PLAN, 30 Nov 2026), each
 * closed by its section quiz. Side quests sit in the stage of the lesson they
 * branch from. The drawings are generated:
 * u9Guide.figures.ts, by scripts/guide_u9.py. This file is loaded only when
 * a student opens the Unit 9 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U9_GUIDE_EXAMPLES } from "./u9Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Enols and enolates",
    optional: false,
    checkpoint: "u9-quiz-a",
    lessons: [
      {
        node: "u9-tautomer",
        ideas: [
          {
            text: "A ketone and its enol are tautomers. One α-hydrogen and one π bond move, so the atoms are the same but they are different molecules.",
            mark: "One α-hydrogen and one π bond move",
            source: "u9-tau-meet",
            quote: "An enol is the C=C-OH partner of a C=O. Only one H and one π bond move, which is why the formula stays the same.",
          },
          {
            text: "One enol per distinct α-carbon that carries an H, because each enol's C=C runs from the C=O carbon to one α-carbon.",
            bridge: { text: "Now add one carbon to change things up. Butan-2-one is a different ketone, and its two sides differ: a CH₃ on one, a CH₂ on the other. So it has two different α-carbons and two enols. The one with more carbon groups on its C=C is the more substituted alkene, so it is the more stable enol.", quotes: [{ source: "u9-tau-count", quote: "Because one side is a CH₃ and the other a CH₂, the two enols are different." }, { source: "u9-kvt-why", quote: "Alkyl groups stabilize it the same way they stabilize an alkene." }] },
            draw: "two",
            source: "u9-tau-count",
            quote: "Each enol's C=C runs from the C=O carbon out to one α-carbon. Count the distinct α-carbons that carry an H, since each one gives its own enol.",
          },
          {
            text: "Both the enol and the enolate are made by taking an H off the α-carbon, which is why no α-H means neither can form.",
            source: "u9-tau-none",
            quote: "Both the enol and the enolate start by taking an H off the α-carbon. So a compound with no α-H can form neither.",
          },
        ],
        example: { source: "u9-tau-meet", quote: "An α-H moves to the oxygen as the C=O becomes C=C." },
      },
      {
        node: "u9-pka",
        ideas: [
          {
            text: "The C-H between two carbonyls is the most acidic in the unit, since both C=O groups share its carbanion's charge.",
            mark: "between two carbonyls",
            source: "u9-pka-meet",
            quote: "Both C=O groups share the charge of its carbanion. That means the C-H between two carbonyls is the most acidic one in the unit.",
          },
          {
            text: "The α-proton ladder runs two C=O near 10, one ketone near 20, one ester near 25, because each step down has an anion that holds its charge less well.",
            source: "u9-pka-ladder",
            quote: "Two C=O near 10, one ketone near 20, one ester near 25. Each step down has an anion that holds its charge less well, so its H is harder to remove.",
          },
          {
            text: "Full deprotonation needs a base whose conjugate acid is weaker than the C-H, because the proton always ends up on the weaker acid.",
            source: "u9-pka-acetone",
            quote: "The proton always ends up on the weaker acid. So for full deprotonation, the base's conjugate acid has to be weaker than the C-H.",
          },
          {
            text: "A doubly activated C-H needs only an alkoxide, because it is a stronger acid than ethanol. Diethyl malonate, near pKa 13, is a clear 3 units below it.",
            source: "u9-pka-malonate",
            quote: "A doubly activated C-H needs only an alkoxide.",
          },
        ],
        example: { source: "u9-pka-meet", quote: "Both C=O groups share its carbanion." },
      },
      {
        node: "u9-enolate-res",
        ideas: [
          {
            text: "Because the charge sits on both O and the α-carbon, an enolate can react at either one, which is what ambident means.",
            mark: "ambident",
            source: "u9-res-atoms",
            quote: "Because the charge sits on both O and the α-carbon, an enolate can react at either one, which is what ambident means.",
          },
          {
            text: "The α-carbon carries part of the enolate's charge, which is why C-alkylation makes its new C-C bond there.",
            source: "u9-res-c",
            quote: "Part of the enolate's charge sits on the α-carbon, which is what lets that carbon act as the nucleophile. In C-alkylation it is the atom that bonds.",
          },
          {
            text: "O-alkylation gives an enol ether because the C=C stays. C-alkylation gives a ketone because the C=O comes back.",
            draw: "two",
            mark: "an enol ether",
            source: "u9-res-o",
            quote: "O-alkylation gives an enol ether because the C=C stays. C-alkylation gives a ketone because the C=O comes back.",
          },
          {
            text: "Three atoms share the dione's charge against two in a simple enolate, which is why its C-H is near pKa 10 and a ketone's is near 20.",
            draw: "three",
            source: "u9-res-acac",
            quote: "In the dione's anion three atoms share the charge, against two in a simple enolate. That extra sharing puts its C-H near pKa 10, where a ketone's is near 20.",
          },
        ],
        example: { source: "u9-res-atoms", quote: "The charge sits on O in one and on the α-carbon in the other." },
      },
      {
        node: "u9-kvt-enolate",
        ideas: [
          {
            text: "LDA at −78 °C gives the kinetic enolate, on the side with more H. The bulky base takes the easiest H, and the cold stops it going back.",
            mark: "the kinetic enolate",
            source: "u9-kvt-meet",
            quote: "A bulky base grabs the easiest H to reach, and at −78 °C the cold stops it going back. So you are left with the kinetic enolate, on the side with more H.",
          },
          {
            text: "Warm, reversible conditions give the thermodynamic enolate, because the enolates swap back and forth until the more substituted one builds up.",
            mark: "the thermodynamic enolate",
            source: "u9-kvt-thermo",
            quote: "Under warm, reversible conditions the enolates swap back and forth. The more substituted one is the more stable, so it builds up and becomes the thermodynamic enolate.",
          },
          {
            text: "Kinetic control needs a base whose conjugate acid cannot hand the proton back, because any reversal lets the enolates equilibrate.",
            draw: "amine",
            source: "u9-kvt-conditions",
            quote: "Kinetic control needs a base whose conjugate acid cannot hand the proton back. Otherwise the enolates swap back and forth until they equilibrate.",
          },
          {
            text: "A quaternary α-carbon cannot enolize, so only one enolate exists.",
            draw: "quaternary",
            source: "u9-kvt-blocked",
            quote: "A quaternary α-carbon cannot enolise, so only one enolate exists.",
          },
        ],
        example: { source: "u9-kvt-meet", quote: "A bulky base grabs the easiest H to reach, and at −78 °C the cold stops it going back. So you are left with the kinetic enolate, on the side with more H." },
      },
    ],
    mistakes: [
      {
        mistake: "Drawing an enol on a carbonyl with no α-H.",
        fix: "Check the carbon next to the C=O first. With no H there, there is nothing to move.",
        source: "u9-tau-none",
        quote: "Both the enol and the enolate start by taking an H off the α-carbon. So a compound with no α-H can form neither.",
      },
      {
        mistake: "Using NaOEt to make a plain ketone's enolate completely.",
        fix: "NaOEt falls short, because ethanol is a stronger acid than a ketone's α-H. LDA works, since diisopropylamine is a far weaker acid.",
        source: "u9-pka-acetone",
        quote: "The proton always ends up on the weaker acid. So for full deprotonation, the base's conjugate acid has to be weaker than the C-H.",
      },
      {
        mistake: "Putting the kinetic enolate on the more substituted side.",
        fix: "Put the C=C toward the less crowded side, where a bulky base can reach.",
        source: "u9-kvt-meet",
        quote: "A bulky base grabs the easiest H to reach, and at −78 °C the cold stops it going back. So you are left with the kinetic enolate, on the side with more H.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Halogenation and alkylation",
    optional: false,
    checkpoint: "u9-quiz-b",
    lessons: [
      {
        node: "u9-halo-acid",
        ideas: [
          {
            text: "Under acid the enol is what reacts. Only one halogen goes on, because the first one slows the next enol.",
            mark: "one halogen",
            source: "u9-ha-meet",
            quote: "Under acid the enol is what reacts. Only one halogen goes on, because the first one slows the next enol.",
          },
          {
            text: "Acid halogenation follows the more substituted enol, so the halogen lands on the more substituted α-carbon.",
            source: "u9-ha-butanone",
            quote: "Acid halogenation follows the more substituted enol, so the halogen lands on the more substituted α-carbon.",
          },
        ],
        example: { source: "u9-ha-butanone", quote: "Acid forms the more substituted enol, toward the CH₂. Bromine lands there." },
      },
      {
        node: "u9-halo-base",
        ideas: [
          {
            text: "Under base, halogenation runs away on one carbon because each Br makes the H left there more acidic.",
            mark: "runs away on one carbon",
            source: "u9-hb-meet",
            quote: "Under base, halogenation runs away on one carbon because each Br makes the H left there more acidic.",
          },
          {
            text: "In the haloform reaction a methyl ketone becomes a carboxylate one carbon shorter, because the CBr₃ carbon is cut off as the leaving group.",
            mark: "a carboxylate one carbon shorter",
            source: "u9-hb-cleave",
            quote: "Hydroxide cuts the CBr₃ carbon off as the leaving group. The methyl ketone has lost a carbon, which leaves a carboxylate one carbon shorter.",
          },
        ],
        example: { source: "u9-hb-meet", quote: "Each Br makes the H left on that carbon more acidic, so the same carbon is hit again and again." },
      },
      {
        node: "u9-haloform",
        ideas: [
          {
            text: "Base puts three I on the CH₃, then hydroxide cuts it off, which is why a methyl ketone gives CHI₃ in the iodoform test.",
            draw: "cut",
            mark: "a methyl ketone gives CHI₃",
            source: "u9-hf-meet",
            quote: "Base puts three I on the CH₃, and then hydroxide cuts it off. That is how a methyl ketone gives CHI₃ in the iodoform test.",
          },
          {
            text: "Only a methyl ketone, CH₃-C=O, passes, since only a CH₃ can carry the three iodines that make it a leaving group.",
            source: "u9-hf-which",
            quote: "Only a CH₃ can carry the three iodines that make it a leaving group. So only a methyl ketone, CH₃-C=O, passes.",
          },
          {
            text: "The carboxylate has one carbon fewer than the methyl ketone, because the methyl carbon leaves as CHI₃.",
            source: "u9-hf-anion",
            quote: "The methyl carbon leaves as CHI₃. The carboxylate keeps the rest, one carbon fewer than the methyl ketone.",
          },
        ],
        example: { source: "u9-hf-meet", quote: "The methyl picks up three iodines, then hydroxide cuts it off as CHI₃, iodoform." },
      },
      {
        node: "u9-alkylation",
        ideas: [
          {
            text: "Enolate alkylation makes its new C-C bond at the α-carbon, because that carbon is the nucleophile in the SN2.",
            mark: "new C-C bond",
            source: "u9-alk-meet",
            quote: "The new C-C bond forms at the α-carbon because in the SN2 that carbon is the nucleophile.",
          },
          {
            text: "The alkylation is an SN2 and anything more hindered eliminates, which is why enolates need methyl or primary halides.",
            source: "u9-alk-halide",
            quote: "The alkylation is an SN2, so enolates need methyl or primary halides. Anything more hindered eliminates instead.",
          },
          {
            text: "The enolate choice sets where the alkyl group goes, because the new bond forms at whichever α-carbon lost its H.",
            source: "u9-alk-kin",
            quote: "The new bond forms at whichever α-carbon lost its H. Pick the enolate and you have picked where the alkyl group goes.",
          },
        ],
        example: { source: "u9-alk-meet", quote: "LDA makes the enolate fully. Its α-carbon then attacks CH₃I in SN2." },
      },
      {
        node: "u9-stork",
        ideas: [
          {
            text: "An enamine is an enolate equivalent. The carbon two atoms from N is the one that attacks, because the N lone pair pushes electron density onto it.",
            mark: "an enolate equivalent",
            source: "u9-st-site",
            quote: "An enamine is an enolate equivalent. The carbon two atoms from N is the one that attacks, because the N lone pair pushes electron density onto it.",
          },
          {
            text: "In the Stork route you alkylate the enamine and then hydrolyze it. The net result is an alkylated ketone, because hydrolysis turns the iminium back into C=O.",
            draw: "iminium",
            mark: "alkylate the enamine and then hydrolyze it",
            source: "u9-st-mei",
            quote: "In the Stork route you alkylate the enamine and then hydrolyse it. The net result is an alkylated ketone, because hydrolysis turns the iminium back into C=O.",
          },
          {
            text: "Only the primary amine has a second N-H to lose, which is why it gives an imine and a secondary amine gives an enamine.",
            draw: "which",
            source: "u9-st-amine",
            quote: "A primary amine has a second N-H to lose and a secondary amine does not. The primary amine gives an imine, the secondary one an enamine.",
          },
        ],
        example: { source: "u9-st-mei", quote: "In the Stork route you alkylate the enamine and then hydrolyse it. The net result is an alkylated ketone, because hydrolysis turns the iminium back into C=O." },
      },
      {
        node: "u9-mannich",
        ideas: [
          {
            text: "In a Mannich reaction an enol adds to an iminium ion. The product is a β-amino ketone because the iminium carbon ends up between the α-carbon and the N.",
            mark: "a β-amino ketone",
            source: "u9-ma-meet",
            quote: "In a Mannich reaction an enol adds to an iminium ion. The product is a β-amino ketone because the iminium carbon ends up between the α-carbon and the N.",
          },
          {
            text: "C=N⁺ is more electrophilic than C=O, which is why the iminium carbon is the Mannich electrophile.",
            source: "u9-ma-ion",
            quote: "C=N⁺ is more electrophilic than C=O. In a Mannich, the enol attacks the iminium carbon.",
          },
          {
            text: "Iminium formation is a condensation, so the methanal oxygen leaves as water.",
            draw: "iminium",
            source: "u9-ma-water",
            quote: "Iminium formation is a condensation, so the methanal oxygen leaves as water.",
          },
        ],
        example: { source: "u9-ma-meet", quote: "In a Mannich reaction an enol adds to an iminium ion. The product is a β-amino ketone because the iminium carbon ends up between the α-carbon and the N." },
      },
      {
        node: "u9-malonic",
        ideas: [
          {
            text: "The malonic synthesis turns R-X into R-CH₂-CO₂H, because one of the two carboxyl carbons leaves as CO₂.",
            mark: "R-CH₂-CO₂H",
            source: "u9-mal-final",
            quote: "At the end, one of the two carboxyl carbons leaves as CO₂. That is how the malonic synthesis turns R-X into R-CH₂-CO₂H.",
          },
          {
            text: "The steps in order: NaOEt takes the H between the two C=O, the enolate attacks R-X by SN2, H₃O⁺ turns both esters into acids, and heat drives off one CO₂.",
            draw: "loss",
            mark: "The steps in order",
            source: "u9-mal-meet",
            quote: "The central carbon's H sits between two C=O, so it is the acidic one. Step one of the malonic synthesis alkylates there.",
          },
          {
            text: "Two ester carbonyls let a mild base do the job, because they bring the C-H down to about pKa 13, below ethanol.",
            draw: "base",
            source: "u9-mal-base",
            quote: "With two ester carbonyls beside it, the C-H drops to about pKa 13, below ethanol. That means a mild base is enough.",
          },
          {
            text: "The central carbon still has one acidic H after the first alkylation. Alkylate again, before the hydrolysis, to add a second branch.",
            draw: "twice",
            source: "u9-mal-twice",
            quote: "After the first alkylation the central carbon still has one acidic H. A second alkylation can use it to put on another branch.",
          },
          {
            text: "A dihalide on malonate closes a ring, because the central carbon has two H and can attack once at each end.",
            draw: "ring",
            source: "u9-mal-ring",
            quote: "The central carbon has two H, so it can attack once at each end of a dihalide. Doing both closes a ring.",
          },
        ],
        example: { source: "u9-mal-final", quote: "At the end, one of the two carboxyl carbons leaves as CO₂. That is how the malonic synthesis turns R-X into R-CH₂-CO₂H." },
      },
      {
        node: "u9-acetoacetic",
        ideas: [
          {
            text: "The acetoacetic synthesis makes methyl ketones, because the ester carbon leaves as CO₂ and the acetyl group stays.",
            draw: "loss",
            mark: "methyl ketones",
            source: "u9-aa-final",
            quote: "The ester carbon leaves as CO₂ and the acetyl group stays. Because that acetyl is CH₃C=O, the acetoacetic synthesis ends in a methyl ketone every time.",
          },
          {
            text: "The steps match the malonic ones: NaOEt, then R-X, then H₃O⁺ and heat. R stays on the central carbon, so R-X becomes CH₃COCH₂R.",
            source: "u9-aa-benzyl",
            quote: "R-X becomes CH₃COCH₂R.",
          },
          {
            text: "Malonic gives acids and acetoacetic gives methyl ketones, because each keeps the one C=O that is not lost as CO₂.",
            source: "u9-aa-class",
            quote: "Each route keeps the one C=O that is not lost as CO₂. For malonic that is an acid, and for acetoacetic a methyl ketone.",
          },
        ],
        example: { source: "u9-aa-final", quote: "The ester hydrolyses to a β-keto acid, which loses CO₂. What remains is a methyl ketone." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting acid halogenation to run on to CX₃.",
        fix: "Draw one X and stop. It takes base to reach CX₃.",
        source: "u9-hb-match",
        quote: "Acid stops at one X because each halogen slows the next enol. Base runs on to CX₃, then cleaves to a carboxylate and HCX₃.",
      },
      {
        mistake: "Alkylating an enolate with a tertiary halide.",
        fix: "A crowded halide eliminates instead. Pick a CH₃ or a primary one.",
        source: "u9-alk-halide",
        quote: "The alkylation is an SN2, so enolates need methyl or primary halides. Anything more hindered eliminates instead.",
      },
      {
        mistake: "Expecting an acid from the acetoacetic route.",
        fix: "Look at which C=O survives. Here it is the ketone, so the product is a methyl ketone.",
        source: "u9-aa-class",
        quote: "Each route keeps the one C=O that is not lost as CO₂. For malonic that is an acid, and for acetoacetic a methyl ketone.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Aldol",
    optional: false,
    checkpoint: "u9-quiz-c",
    lessons: [
      {
        node: "u9-aldol",
        ideas: [
          {
            text: "An aldol addition gives a β-hydroxy carbonyl, because the enolate's α-carbon adds to a C=O and that oxygen ends up as the OH.",
            mark: "a β-hydroxy carbonyl",
            source: "u9-ald-meet",
            quote: "The enolate's α-carbon adds to a C=O, and that oxygen becomes the OH. The OH sits on the carbon next to the α-carbon, which makes the product a β-hydroxy carbonyl.",
          },
          {
            text: "The new bond runs from the α-carbon to the C=O carbon because one is the nucleophile and the other the electrophile.",
            draw: "ion",
            source: "u9-ald-bond",
            quote: "The bond runs from α-carbon to C=O carbon because one is the nucleophile and the other the electrophile.",
          },
          {
            text: "The aldol is reversible, so base can cut the new C-C bond again and hand back the two carbonyl compounds.",
            mark: "cut the new C-C bond again",
            source: "u9-ald-retro",
            quote: "The aldol is reversible. That means base can cut the new C-C bond again and hand back the two carbonyl compounds.",
          },
        ],
        example: { source: "u9-ald-meet", quote: "The new C-C bond links the α-carbon to the carbonyl carbon." },
      },
      {
        node: "u9-aldol-cond",
        ideas: [
          {
            text: "Condensation is aldol plus loss of water by E1cb. The OH leaves from the enolate, which is why the C=C ends up next to the C=O.",
            draw: "e1cb",
            mark: "aldol plus loss of water",
            source: "u9-cond-meet",
            quote: "Condensation is aldol plus loss of water by E1cb. The OH leaves from the enolate, which is why the C=C ends up next to the C=O.",
          },
          {
            text: "The C=C forms between α and β because that is where it can be conjugated with the C=O.",
            source: "u9-cond-why",
            quote: "The C=C forms between α and β because that is where it can be conjugated with the C=O.",
          },
          {
            text: "The OH can only leave once the enolate has formed, which means E1cb needs an α-H.",
            source: "u9-cond-stuck",
            quote: "The OH can only leave once the enolate has formed, which means E1cb needs an α-H.",
          },
        ],
        example: { source: "u9-cond-propanal", quote: "Aldol to the β-hydroxy aldehyde, then water leaves between C2 and C3." },
      },
      {
        node: "u9-knoevenagel",
        ideas: [
          {
            text: "A Knoevenagel is an aldol condensation with a stabilized donor, which is why a weak amine base is enough.",
            mark: "a stabilized donor",
            source: "u9-kn-meet",
            quote: "A Knoevenagel is an aldol condensation with a stabilized donor, which is why a weak amine base is enough.",
          },
          {
            text: "The donor is a CH₂ between two withdrawing groups, which makes its C-H far more acidic than a plain ketone's.",
            source: "u9-kn-donor",
            quote: "Knoevenagel donors sit between two withdrawing groups, because a weak amine base needs a C-H that is far more acidic than a plain ketone's.",
          },
          {
            text: "A nitrile activates a CH₂ like a C=O does, so the CH₂ between C≡N and the ester is acidic enough to be the donor.",
            draw: "nitrile",
            source: "u9-kn-cyano",
            quote: "A nitrile activates a CH₂ the way a C=O does. With C≡N on one side and the ester on the other, that CH₂ is acidic enough to be the donor.",
          },
        ],
        example: { source: "u9-kn-meet", quote: "The doubly activated CH₂ adds to the aldehyde, then water leaves to form a C=C." },
      },
      {
        node: "u9-crossed",
        ideas: [
          {
            text: "A crossed aldol runs clean when one partner has no α-H. That partner cannot form an enolate, so it can only be attacked.",
            mark: "no α-H",
            source: "u9-cx-meet",
            quote: "A crossed aldol runs clean when one partner has no α-H. That partner cannot form an enolate, so it can only be attacked.",
          },
          {
            text: "A preformed enolate controls which partner is the donor, because LDA has converted all of the ketone before the aldehyde goes in.",
            source: "u9-cx-lda",
            quote: "LDA turns all of the ketone into its enolate before the aldehyde goes in. So the ketone is already the donor before the two ever meet.",
          },
          {
            text: "Methanal is the best acceptor of all. It has no α-H, so it never competes as the donor.",
            draw: "methanal",
            source: "u9-cx-hcho",
            quote: "Methanal is the best acceptor of all.",
          },
        ],
        example: { source: "u9-cx-meet", quote: "Benzaldehyde has no α-H, so it is only the acceptor." },
      },
      {
        node: "u9-directed",
        ideas: [
          {
            text: "In a directed aldol, make one enolate fully and then add the acceptor, so that the acceptor never meets base and cannot become a donor.",
            mark: "make one enolate fully",
            source: "u9-di-meet",
            quote: "Make one enolate fully, then add the acceptor. The acceptor never meets base, so it cannot turn into a donor.",
          },
          {
            text: "The enolate's carbon decides the product's skeleton, because the new C-C bond starts from it.",
            draw: "ion",
            source: "u9-di-thermo",
            quote: "The new C-C bond starts from the enolate's carbon. Whichever carbon that is sets the product's skeleton.",
          },
        ],
        example: { source: "u9-di-meet", quote: "LDA makes the kinetic enolate on the CH₃ side." },
      },
      {
        node: "u9-intra",
        ideas: [
          {
            text: "Five- and six-membered rings win the intramolecular aldol, because the smaller rings an inner α-carbon could close are too strained.",
            mark: "Five- and six-membered rings",
            source: "u9-in-meet",
            quote: "The smaller rings an inner α-carbon could close are too strained. That means five- and six-membered rings win the intramolecular aldol.",
          },
          {
            text: "Number the ring atoms from the α-carbon to the attacked C=O carbon, since those two end up bonded to each other in the ring.",
            source: "u9-in-size",
            quote: "The α-carbon and the attacked C=O carbon end up bonded to each other. Number the ring atoms from one to the other to get the ring size.",
          },
          {
            text: "1,5-Diketones give six-membered rings, since a terminal α-carbon sits five bonds from the far C=O.",
            draw: "six",
            source: "u9-in-which",
            quote: "A terminal α-carbon of a 1,5-diketone sits five bonds from the far C=O. When those two bond, the ring is six-membered.",
          },
        ],
        example: { source: "u9-in-meet", quote: "A terminal α-carbon reaches the other C=O, closing a five-membered ring." },
      },
    ],
    mistakes: [
      {
        mistake: "Putting the aldol OH on the α-carbon.",
        fix: "It sits on the β-carbon, because the attacked C=O carbon ends up two carbons from the donor's C=O.",
        source: "u9-ald-beta",
        quote: "The attacked C=O carbon ends up two carbons from the donor's C=O. That puts the OH on the β-carbon, so aldol products are β-hydroxy aldehydes or ketones.",
      },
      {
        mistake: "Mixing two enolizable partners and expecting one product.",
        fix: "Pick one donor. Use an aldehyde with no α-H, or make one enolate first with LDA.",
        source: "u9-cx-meet",
        quote: "A crossed aldol runs clean when one partner has no α-H. That partner cannot form an enolate, so it can only be attacked.",
      },
      {
        mistake: "Closing a four-membered ring in an intramolecular aldol.",
        fix: "A four-membered ring is too strained, so the five- or six-membered ring forms instead.",
        source: "u9-in-other",
        quote: "The inner α-carbon loses because the ring it would close has four atoms, which is too strained.",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Claisen and feasibility",
    optional: false,
    checkpoint: "u9-quiz-d",
    lessons: [
      {
        node: "u9-claisen",
        ideas: [
          {
            text: "In a Claisen an ester enolate does acyl substitution on another ester, so the product keeps a C=O where the OEt left.",
            draw: "attack",
            mark: "acyl substitution on another ester",
            source: "u9-cl-meet",
            quote: "An ester enolate attacks another ester and the OEt leaves, an acyl substitution. The product keeps a C=O where the OEt was.",
          },
          {
            text: "You need a full equivalent of base because the last step uses it up, deprotonating the β-keto ester.",
            draw: "last",
            source: "u9-cl-drive",
            quote: "You need a full equivalent of base because the last step uses it up, deprotonating the β-keto ester.",
          },
          {
            text: "A Claisen needs two α-H on the donor. One is lost to make the enolate, and ethoxide takes the other at the end, which is what pulls the reaction forward.",
            mark: "two α-H",
            source: "u9-cl-dead",
            quote: "A Claisen needs two α-H on the donor. One is lost to make the enolate, and ethoxide takes the other at the end, which is what pulls the reaction forward.",
          },
          {
            text: "Match the alkoxide to the ester's alkoxy group, because then any exchange at the ester puts back the same OR.",
            source: "u9-cl-base",
            quote: "Match the alkoxide to the ester's alkoxy group. Then any exchange at the ester puts back the same OR, so the ester comes through unchanged.",
          },
        ],
        example: { source: "u9-cl-meet", quote: "When ethoxide leaves, the result is a β-keto ester." },
      },
      {
        node: "u9-reformatsky",
        ideas: [
          {
            text: "In a Reformatsky reaction a zinc ester enolate adds to a ketone or aldehyde, so the C=O it attacks becomes a C-OH.",
            mark: "a zinc ester enolate",
            source: "u9-rf-meet",
            quote: "A zinc ester enolate adds to the ketone or aldehyde. The C=O it attacks becomes a C-OH.",
          },
          {
            text: "Reformatsky products are β-hydroxy esters, like an ester aldol, since the C-OH carbon is the one bonded to the ester's α-carbon.",
            source: "u9-rf-beta",
            quote: "Reformatsky products are β-hydroxy esters, like an ester aldol, since the C-OH carbon is the one bonded to the ester's α-carbon.",
          },
          {
            text: "The carbon that held Br is the one that bonds, because zinc goes into the C-Br bond and turns that carbon into the nucleophile.",
            draw: "zinc",
            source: "u9-rf-chx",
            quote: "Zinc goes into the C-Br bond and turns that carbon into the nucleophile. The carbon that held Br is the one that bonds.",
          },
        ],
        example: { source: "u9-rf-meet", quote: "Zinc inserts into C-Br to make a zinc enolate." },
      },
      {
        node: "u9-dieckmann",
        ideas: [
          {
            text: "A Dieckmann is a Claisen inside one molecule, so the β-keto ester it gives is a ring.",
            mark: "a Claisen inside one molecule",
            source: "u9-dk-meet",
            quote: "Think of a Dieckmann as a Claisen inside one molecule. Since the enolate and the ester it attacks belong to the same chain, the β-keto ester comes out as a ring.",
          },
          {
            text: "One ester carbon stays outside the ring, which means ring size is chain length minus one.",
            source: "u9-dk-which",
            quote: "One ester carbon stays outside the ring, which means ring size is chain length minus one.",
          },
          {
            text: "Dieckmann then decarboxylation makes a cyclic ketone, because hydrolysis leaves a CO₂H next to the ring C=O and a β-keto acid loses CO₂ on heating.",
            draw: "ketone",
            source: "u9-dk-decarb",
            quote: "Hydrolysis leaves a CO₂H next to the ring C=O, and a β-keto acid loses CO₂ on heating. After Dieckmann and decarboxylation, a cyclic ketone is what remains.",
          },
        ],
        example: { source: "u9-dk-meet", quote: "this Claisen closes a five-membered ring." },
      },
      {
        node: "u9-crossed-claisen",
        ideas: [
          {
            text: "A crossed Claisen works when one ester has no α-H, because that ester can only be the acceptor.",
            mark: "no α-H",
            source: "u9-cc-meet",
            quote: "An ester with no α-H cannot form an enolate, so it can only be the acceptor. That is what makes a crossed Claisen work.",
          },
          {
            text: "No carbonate, formate, benzoate or oxalate has an α-H, so each can only be an acceptor.",
            draw: "acceptors",
            source: "u9-cc-acceptor",
            quote: "No carbonate, formate, benzoate or oxalate has an α-H, so each can only be an acceptor.",
          },
          {
            text: "The base makes the more acidic partner's enolate first, which is why that partner is the donor.",
            source: "u9-cc-ketone",
            quote: "The base makes the enolate of the more acidic partner first. Since the enolate is the nucleophile, that partner becomes the donor.",
          },
        ],
        example: { source: "u9-cc-meet", quote: "Ethyl benzoate has no α-H, so only ethyl acetate makes an enolate." },
      },
      {
        node: "u9-feasible",
        ideas: [
          {
            text: "With no α-H there is nothing to take, so no enolate forms.",
            mark: "no α-H",
            source: "u9-fe-meet",
            quote: "With no α-H there is nothing to take, so no enolate forms.",
          },
          {
            text: "Keq for a proton transfer is 10 raised to the pKa of the acid formed minus the pKa of the acid used up.",
            source: "u9-fe-keq",
            quote: "Keq for a proton transfer is 10 raised to the pKa of the acid formed minus the pKa of the acid used up.",
          },
          {
            text: "A self-Claisen needs two α-H on the donor carbon, because one makes the enolate and the second is taken from the product at the end.",
            source: "u9-fe-self",
            quote: "A self-Claisen needs two α-H on the donor carbon. One is lost making the enolate, and the second is taken from the product at the end, which is what pulls the reaction forward.",
          },
          {
            text: "Compare the base's conjugate acid with the α-H's own pKa, not with hydroxide.",
            source: "u9-fe-strong",
            quote: "Compare the base's conjugate acid with the α-H's own pKa, not with hydroxide.",
          },
        ],
        example: { source: "u9-fe-self", quote: "A self-Claisen needs two α-H on the donor carbon." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting any ester with an α-H to do a self-Claisen with NaOEt.",
        fix: "Count the α-H. With one, ethoxide has none left to take at the end, and that last step is the one that drives it.",
        source: "u9-fe-self",
        quote: "One is lost making the enolate, and the second is taken from the product at the end, which is what pulls the reaction forward.",
      },
      {
        mistake: "Using a catalytic amount of base for a Claisen.",
        fix: "Use one whole equivalent. At the end the β-keto ester hands its proton to it.",
        source: "u9-cl-drive",
        quote: "You need a full equivalent of base because the last step uses it up, deprotonating the β-keto ester.",
      },
      {
        mistake: "Making the ester the donor when a ketone is in the same flask.",
        fix: "Compare the two pKa values. Near 20 beats near 25, so the ketone is the donor.",
        source: "u9-cc-ketone",
        quote: "The base makes the enolate of the more acidic partner first. Since the enolate is the nucleophile, that partner becomes the donor.",
      },
    ],
  },
  {
    id: "e",
    label: "Stage E",
    title: "Conjugate addition and annulation",
    optional: false,
    checkpoint: "u9-quiz-e",
    lessons: [
      {
        node: "u9-michael",
        ideas: [
          {
            text: "In a Michael addition a soft, stabilized nucleophile adds to the β-carbon, because conjugation with the C=O leaves that carbon electron-poor.",
            draw: "beta",
            mark: "the β-carbon",
            source: "u9-mi-meet",
            quote: "Conjugation with the C=O leaves the β-carbon electron-poor. In a Michael addition, a soft, stabilized nucleophile adds there.",
          },
          {
            text: "An acceptor is C=C-C=O, or C=C-C≡N, because the electron-poor group in conjugation with the C=C makes its far end electrophilic.",
            draw: "acceptors",
            source: "u9-mi-acceptor",
            quote: "A Michael acceptor is C=C-C=O (or C=C-C≡N).",
          },
          {
            text: "Michael donors are usually 1,3-dicarbonyls, because a mild base deprotonates them fully and their stabilized enolates add 1,4.",
            draw: "donor",
            source: "u9-mi-donor",
            quote: "A mild base deprotonates a 1,3-dicarbonyl fully, and its stabilized enolate adds 1,4. That is why Michael donors are usually 1,3-dicarbonyls.",
          },
        ],
        example: { source: "u9-mi-meet", quote: "The malonate carbon adds to the β-carbon, the CH₂ end of the C=C. The ketone survives." },
      },
      {
        node: "u9-cuprate",
        ideas: [
          {
            text: "Use a cuprate for 1,4 and a Grignard or RLi for 1,2, because the soft reagent goes to the β-carbon and the hard ones go to the C=O carbon.",
            mark: "a cuprate for 1,4",
            source: "u9-cu-reagent",
            quote: "The soft cuprate goes to the β-carbon, while the hard Grignard and RLi go to the C=O carbon. Reach for the cuprate for 1,4 and the Grignard or RLi for 1,2.",
          },
          {
            text: "The group on copper is the group that arrives, so read the cuprate off the new substituent at C3.",
            source: "u9-cu-retro",
            quote: "The group on copper is the group that arrives, so read the cuprate off the new substituent at C3.",
          },
          {
            text: "1,4-Addition can build a quaternary carbon, because a cuprate still adds to a β-carbon that already carries two groups.",
            draw: "quaternary",
            source: "u9-cu-quat",
            quote: "A cuprate still adds to a β-carbon that already carries two groups. A 1,4-addition can build a quaternary carbon that way.",
          },
        ],
        example: { source: "u9-cu-mvk", quote: "Ethyl bonds to the CH₂ end of the C=C, which extends the chain to six carbons." },
      },
      {
        node: "u9-robinson",
        ideas: [
          {
            text: "A Robinson annulation is a Michael addition followed by an intramolecular aldol condensation. The Michael step makes a 1,5-diketone, which is why the new ring has six atoms.",
            mark: "six atoms",
            source: "u9-rob-meet",
            quote: "A Robinson annulation is a Michael addition followed by an intramolecular aldol condensation. The Michael step makes a 1,5-diketone, which is why the new ring has six atoms.",
          },
          {
            text: "The Michael comes first because it joins the two pieces. Only then is there a diketone for the aldol to close into a ring.",
            source: "u9-rob-order",
            quote: "The Michael comes first because it joins the two pieces. Only then is there a diketone for the aldol to close into a ring.",
          },
        ],
        example: { source: "u9-rob-meet", quote: "Michael addition first, then the new chain's methyl attacks the ring C=O and closes a six-membered ring. Water leaves last." },
      },
      {
        node: "u9-retro",
        ideas: [
          {
            text: "Find the methyl ketone, then the R on its α-carbon. CH₃COCH₂ is always the acetoacetate's part, which means that R came from the halide.",
            mark: "the R on its α-carbon",
            source: "u9-re-aa",
            quote: "Find the methyl ketone, then the R on its α-carbon.",
          },
          {
            text: "Disconnect the α-to-β bond of the β-hydroxy carbonyl, because that is the bond the aldol made.",
            draw: "aldol",
            source: "u9-re-aldol",
            quote: "The aldol made the bond from the α-carbon to the β-carbon. Disconnect that bond and you are back at the two partners.",
          },
          {
            text: "An enone's C=C marks the aldol bond, so cut there. The C=O side was the donor.",
            draw: "enone",
            source: "u9-re-enone",
            quote: "An enone's C=C marks the aldol bond, so cut there. The C=O side was the donor.",
          },
          {
            text: "The β-carbon is where a cuprate attacks an enone, which is why a group β to a ketone suggests a conjugate addition.",
            source: "u9-re-cuprate",
            quote: "A cuprate attacks an enone at the β-carbon. So a group β to a ketone hints that a conjugate addition put it there.",
          },
        ],
        example: { source: "u9-re-aa", quote: "Pentan-2-one is CH₃CO-CH₂-CH₂CH₃, so removing CH₃COCH₂ leaves an ethyl." },
      },
    ],
    mistakes: [
      {
        mistake: "Adding a Michael donor to the carbonyl carbon.",
        fix: "Conjugate addition is at the β-carbon, since resonance with the C=O puts a partial positive charge there.",
        source: "u9-mi-site",
        quote: "Conjugate addition is at the β-carbon, because resonance with the C=O puts a partial positive charge there.",
      },
      {
        mistake: "Using a Grignard for a 1,4-addition.",
        fix: "Cuprates and stabilized enolates are soft, so they add 1,4. A hard Grignard adds 1,2.",
        source: "u9-cu-match",
        quote: "Cuprates and stabilized enolates add 1,4 because they are soft. Grignards are hard, so they add 1,2.",
      },
      {
        mistake: "Running the aldol before the Michael in a Robinson annulation.",
        fix: "Join the two pieces first. Until then there is no second C=O to close onto.",
        source: "u9-rob-order",
        quote: "The Michael comes first because it joins the two pieces. Only then is there a diketone for the aldol to close into a ring.",
      },
    ],
  },
];

export const U9_GUIDE: UnitGuide = {
  unitId: "u9",
  intro:
    "This unit is about the carbon next to a C=O, and the enol or enolate it can become. That carbon then takes on halogens and alkyl groups, and it builds bigger molecules in the aldol, the Claisen and the Michael.",
  stages: STAGES,
  examples: U9_GUIDE_EXAMPLES,
  placeholder: true,
};
