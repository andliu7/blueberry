/**
 * Unit 5's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 5 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU5.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases of
 * those quotes, nothing more.
 *
 * Side quests sit in the stage of the lesson they branch from, straight after
 * it, so a student meets them beside it. The drawings are generated:
 * u5Guide.figures.ts, by scripts/guide_u5.py, with wedges wherever the pool
 * carries stereochemistry. This file is loaded only when a student opens the
 * Unit 5 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U5_GUIDE_EXAMPLES } from "./u5Guide.figures";

const STAGES: readonly GuideStage[] = [
  // 30 Nov 2026 (UNIT-5-PLAN "Stages"): re-cut to the plan's four sections, each closed by its section quiz.
  {
    id: "a",
    label: "Stage A",
    title: "OH activation",
    optional: false,
    checkpoint: "u5-quiz-a",
    lessons: [
      {
        node: "u5-roh-rx",
        ideas: [
          {
            text: "PBr₃ is the no-cation route. Bromide displaces the activated oxygen from behind, so the C-O carbon becomes the C-Br carbon, inverted at a stereocenter.",
            draw: "activated",
            mark: "the no-cation route",
            source: "u5-rx-meet",
            quote: "PBr₃ is the no-cation route. Bromide displaces the activated oxygen from behind, so the C-O carbon becomes the C-Br carbon.",
          },
          {
            text: "HX makes a cation. When one shift would make it more substituted, and so more stable, it moves before the halide arrives.",
            draw: "shift",
            source: "u5-rx-shift",
            quote: "A tertiary cation is more stable than a secondary one, and here a tertiary C-H sits right next door.",
          },
          {
            text: "SOCl₂ sheds SO₂ gas and HCl, which is why the reaction runs one way.",
            source: "u5-rx-socl2",
            quote: "SOCl₂ turns C-OH into C-Cl and sheds SO₂ gas and HCl, which is why the reaction runs one way.",
          },
        ],
        example: { source: "u5-rx-noshift", quote: "HBr makes one and PBr₃ never does, which is the whole reason one alcohol gives two different bromides." },
      },
      {
        node: "u5-appel",
        ideas: [
          {
            text: "The Appel reaction is another OH to Br swap at the same carbon, with no cation. Bromide walks in from behind as the activated oxygen leaves.",
            draw: "activated",
            mark: "with no cation",
            source: "u5-ap-meet",
            quote: "Bromide pushes it out from behind, so Br lands on the carbon that held the OH and no cation ever forms.",
          },
          {
            text: "Bromide attacks from behind, so at a stereocenter the Appel inverts, as PBr₃ does.",
            source: "u5-ap-invert",
            quote: "Bromide comes in behind the C-O bond while the oxygen leaves as Ph₃P=O, and the other three groups flip through.",
          },
          {
            text: "Phosphorus ends up as Ph₃P=O. The P=O bond is strong, so forming it pays for the reaction.",
            draw: "oxide",
            mark: "Ph₃P=O",
            source: "u5-ap-byproducts",
            quote: "That P=O bond is strong, so forming it pays for the reaction.",
          },
        ],
        example: { source: "u5-ap-noshift", quote: "No cation forms in the Appel, so nothing can shift. Br takes the place of the activated oxygen on C2." },
      },
      {
        node: "u5-tosylate",
        ideas: [
          {
            text: "The alcohol's O attacks sulfur, so tosylation makes a good leaving group on oxygen without touching the carbon.",
            mark: "without touching the carbon",
            source: "u5-ts-meet",
            quote: "The alcohol's oxygen is the nucleophile, and it attacks sulfur, so the C-O bond never breaks.",
          },
          {
            text: "Only the O-H bond reacts when the tosylate forms, which is why the configuration survives. The inversion comes later, when a nucleophile displaces it.",
            mark: "The inversion comes later",
            source: "u5-ts-retain",
            quote: "Only the O-H bond reacts, and none of the four bonds to the stereocentre breaks, so R stays R. Inversion waits for the next step, when a nucleophile pushes the tosylate out.",
          },
          {
            text: "Mesylate and tosylate do the same job. Each turns OH into a leaving group, and since only the O-H reacts, carbon is never touched.",
            draw: "mesylate",
            source: "u5-ts-mesyl",
            quote: "MsCl reacts at the O-H the same way TsCl did, so the ring carbon keeps its oxygen.",
          },
        ],
        example: { source: "u5-ts-two-step", quote: "Tosylation keeps the configuration and SN2 inverts it, so the net is one inversion." },
      },
      {
        node: "u5-dehydration",
        ideas: [
          {
            text: "Dehydration removes H from one carbon and OH from the next, which leaves an alkene and water.",
            mark: "an alkene and water",
            source: "u5-dh-meet",
            quote: "Acid turns the OH into water, which can leave. The cation left behind then loses an H from the next carbon over, and that makes the C=C.",
          },
          {
            text: "From the cation, lose the H that gives the most substituted alkene. More carbons on the C=C make it more stable, so that alkene is major.",
            source: "u5-dh-zaitsev",
            quote: "Losing the CH₂ hydrogen puts three carbons on the C=C, the more stable alkene, and that one is major.",
          },
          {
            text: "In acid a cation forms, so rearrange first, then eliminate toward the most substituted alkene.",
            draw: "shift",
            source: "u5-dh-shift",
            quote: "One methyl moves over to make the cation tertiary, and only then does an H leave, from the side that puts four carbons on the C=C.",
          },
          {
            text: "Losing water to make the cation is the slow step, so E1 rate follows the cation. Tertiary is faster than secondary, which is faster than primary.",
            mark: "Tertiary is faster than secondary, which is faster than primary",
            source: "u5-dh-rate",
            quote: "Losing water to make the cation is the slow step, so the alcohol that makes the most stable cation gets there first. That puts tertiary ahead of secondary, and secondary ahead of primary.",
          },
        ],
        example: { source: "u5-dh-pocl3", quote: "On the POCl₃ route pyridine takes the H in the same step the oxygen leaves, so no cation ever forms and nothing can rearrange." },
      },
      {
        node: "u5-pinacol",
        ideas: [
          {
            text: "In a pinacol rearrangement the diol loses water and a group shifts, which leaves an O-stabilized cation that ends as a C=O.",
            mark: "ends as a C=O",
            source: "u5-pn-meet",
            quote: "The charge now sits on the carbon that still has its OH, where the oxygen's lone pair steadies it, and that carbon ends as the C=O of pinacolone.",
          },
          {
            text: "The group that moves comes off the carbon that keeps its OH, which lets that OH's lone pair steady the new cation.",
            mark: "the carbon that keeps its OH",
            source: "u5-pn-moves",
            quote: "A methyl moves, and the OH it leaves behind uses its lone pair to steady the new cation.",
          },
          {
            text: "Water leaves from whichever carbon gives the better cation. A primary cation is too unstable to form, so the tertiary OH is the one that goes.",
            source: "u5-pn-which-oh",
            quote: "Losing the CH₂ one would leave a primary cation, which is too unstable to form, so the better cation decides which water goes.",
          },
        ],
        example: { source: "u5-pn-meet", quote: "One OH leaves as water. A methyl shifts to the cation, then the other C-OH becomes C=O, which gives pinacolone." },
      },
    ],
    mistakes: [
      {
        mistake: "Using HBr on an alcohol whose skeleton must not move.",
        fix: "Use Appel or PBr₃, which make no cation, so nothing rearranges.",
        source: "u5-ap-noshift",
        quote: "A hydride shift needs a cation, and the Appel never makes one, so Br takes the activated oxygen's place on C2.",
      },
      {
        mistake: "Inverting the stereocenter when the tosylate is made.",
        fix: "Tosylation is an O-H reaction, so carbon stays untouched until a nucleophile arrives.",
        source: "u5-ts-bond",
        quote: "So the O-H bond breaks, and the carbon is left alone until a nucleophile arrives later.",
      },
      {
        mistake: "Expecting POCl₃ and pyridine to shift a cation, like hot acid.",
        fix: "POCl₃ makes no cation, so nothing can rearrange.",
        source: "u5-dh-pocl3",
        quote: "On the POCl₃ route pyridine takes the H in the same step the oxygen leaves, so no cation ever forms and nothing can rearrange.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Oxidation, ethers and protection",
    optional: false,
    checkpoint: "u5-quiz-b",
    lessons: [
      {
        node: "u5-oxidation",
        ideas: [
          {
            text: "PCC runs without water, so it takes a primary alcohol one level up, to the aldehyde, and no further.",
            mark: "to the aldehyde",
            source: "u5-ox-meet",
            quote: "PCC takes a primary alcohol one level up, to the aldehyde. It stops there because without water no hydrate forms to oxidize again.",
          },
          {
            text: "A secondary alcohol stops at the ketone, since its carbon then has no C-H left to oxidize.",
            draw: "ketone",
            source: "u5-ox-sec",
            quote: "No C-H is left on that carbon, so it can go no further.",
          },
          {
            text: "Every oxidant here works by removing an H from the carbinol carbon. With no C-H there, a tertiary alcohol has nothing to oxidize.",
            mark: "nothing to oxidize",
            source: "u5-ox-tert",
            quote: "Every oxidant in this lesson works by taking an H off the C-OH carbon.",
          },
        ],
        example: { source: "u5-ox-jones", quote: "In water it adds H₂O to make a hydrate with a fresh C-OH, and Jones oxidizes that too, which takes it two steps up the ladder to the carboxylic acid." },
      },
      {
        node: "u5-swern",
        ideas: [
          {
            text: "The Swern runs dry. With no water there is no hydrate, so it stops a primary alcohol at the aldehyde.",
            mark: "stops a primary alcohol at the aldehyde",
            source: "u5-sw-meet",
            quote: "There is no water in a Swern flask, so the aldehyde never forms a hydrate and has no new C-OH to oxidize.",
          },
          {
            text: "A tertiary C-OH carbon has no H to remove, so tertiary alcohols resist every oxidant on this list.",
            source: "u5-sw-tert",
            quote: "Without that H the Swern has nothing to remove, so the alcohol comes back as it went in.",
          },
          {
            text: "Aqueous Jones is the opposite case. The aldehyde takes up water, and that hydrate is oxidized to the acid.",
            draw: "hydrate",
            mark: "that hydrate",
            source: "u5-sw-pair",
            quote: "Jones runs in aqueous acid, so its aldehyde turns into a hydrate and gets oxidized again to pentanoic acid, while the dry Swern leaves pentanal alone.",
          },
          {
            text: "Dess-Martin periodinane (DMP) and TEMPO with NaOCl are mild too. Each takes a primary alcohol to the aldehyde and stops.",
            source: "u5-sw-tempo",
            quote: "TEMPO is a mild oxidant like PCC or the Swern, so it takes a primary alcohol to the aldehyde and stops.",
          },
        ],
        example: { source: "u5-sw-meet", quote: "There is no water in a Swern flask, so the aldehyde never forms a hydrate and has no new C-OH to oxidize." },
      },
      {
        node: "u5-williamson",
        ideas: [
          {
            text: "Backside attack needs an uncrowded carbon, which is why a Williamson pairs an alkoxide with a methyl or primary halide.",
            mark: "methyl or primary halide",
            source: "u5-wl-meet",
            quote: "That backside attack only works on an uncrowded carbon, which is why a Williamson needs a methyl or primary halide.",
          },
          {
            text: "Three methyls block the back of a tertiary carbon. Add an alkoxide and you get elimination, not an ether.",
            draw: "elimination",
            mark: "elimination",
            source: "u5-wl-e2",
            quote: "Three methyls wall off the back of the C-Br carbon, so methoxide cannot get in to substitute.",
          },
          {
            text: "In a Williamson the carbon that gets attacked belongs to the halide, so the alcohol's carbon is never touched and keeps its configuration.",
            mark: "belongs to the halide",
            source: "u5-wl-retain",
            quote: "The carbon that gets attacked is the CH₃ of iodomethane, not the stereocentre.",
          },
        ],
        example: { source: "u5-wl-pair", quote: "Bulk is harmless on the attacking side, but the carbon being hit has to be open, so the tert-butyl goes on oxygen and the methyl on iodine." },
      },
      {
        node: "u5-thiols",
        ideas: [
          {
            text: "A thiol is R-SH, the sulfur version of an alcohol. A sulfide is R-S-R, and a sulfoxide or sulfone adds one or two S=O.",
            mark: "R-SH",
            source: "u5-th-meet",
            quote: "A thiol is R-SH, the sulfur version of an alcohol, so the thiol is the one with an S-H.",
          },
          {
            text: "Sulfide goes to sulfoxide and then sulfone, one O at a time, so one equivalent of H₂O₂ stops at the sulfoxide.",
            draw: "sulfone",
            mark: "one O at a time",
            source: "u5-th-ox1",
            quote: "Sulfide goes to sulfoxide and then sulfone, one O at a time, so one equivalent of H₂O₂ stops at the sulfoxide.",
          },
          {
            text: "A mild oxidant takes the H off each S and the two sulfurs bond to each other, which is how thiols become disulfides.",
            draw: "disulfide",
            source: "u5-th-disulfide",
            quote: "Thiols oxidize to disulfides because a mild oxidant takes the H off each S, leaving the two sulfurs to bond.",
          },
        ],
        example: { source: "u5-th-nash", quote: "HS⁻ is a strong nucleophile on a primary carbon, which makes for a clean SN2. Br leaves as SH takes its place." },
      },
      {
        node: "u5-protecting",
        ideas: [
          {
            text: "Silyl protection turns O-H into O-SiR₃, which survives bases and Grignards.",
            mark: "O-H into O-SiR₃",
            source: "u5-pg-meet",
            quote: "That ether survives bases and Grignards, because the O-H proton a Grignard would grab is gone.",
          },
          {
            text: "Protect any O-H or N-H before making a Grignard or organolithium. Otherwise a strong base like the Grignard takes that proton.",
            source: "u5-pg-why",
            quote: "Leave the OH bare and the reagent takes that proton and destroys itself",
          },
          {
            text: "Fluoride attacks only silicon, and H₂ on Pd cuts only the benzylic C-O. That is what lets orthogonal groups come off one at a time.",
            draw: "benzyl",
            source: "u5-pg-orthogonal",
            quote: "Fluoride attacks only silicon, and the benzyl ether has none, so it sits through TBAF untouched.",
          },
          {
            text: "Dihydropyran and a trace of acid turn R-OH into a THP ether. It is an acetal, so aqueous acid takes it off.",
            draw: "thp",
            mark: "a THP ether",
            source: "u5-pg-thp",
            quote: "A THP ether is an acetal. The alcohol bonds to the carbon beside the ring O, the one carbon where that oxygen can stabilize the cation with its lone pair.",
          },
        ],
        example: { source: "u5-pg-tbaf", quote: "Fluoride attacks silicon, breaking the Si-O bond. The alcohol comes back unchanged." },
      },
    ],
    mistakes: [
      {
        mistake: "Stopping a primary alcohol at the aldehyde with Jones reagent.",
        fix: "Jones has water in it. The aldehyde picks some up and is oxidized again, so expect the acid.",
        source: "u5-ox-jones",
        quote: "In water the aldehyde forms its hydrate, a new C-OH that Jones oxidizes again.",
      },
      {
        mistake: "Classifying cyclohexylmethanol as secondary because of the ring.",
        fix: "Classify by the carbon holding OH, which makes CH₂OH primary.",
        source: "u5-ox-pcc-ring",
        quote: "The OH sits on a CH₂ outside the ring, and that CH₂ has only one carbon neighbour, which makes this a primary alcohol.",
      },
      {
        mistake: "Making an aryl ether from an aryl halide and an alkoxide.",
        fix: "An aryl halide does not do SN2, so the aryl group must sit on the oxygen.",
        source: "u5-wl-aryl",
        quote: "Bromobenzene's C-Br carbon is sp² and sits inside the ring, so nothing can reach its back side.",
      },
      {
        mistake: "Forming a Grignard next to an unprotected OH.",
        fix: "It would take that proton and destroy itself. Cover the OH as a silyl ether first.",
        source: "u5-pg-why",
        quote: "Formed next to an O-H, it takes that proton, destroying itself.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Ethers and epoxidation",
    optional: false,
    checkpoint: "u5-quiz-c",
    lessons: [
      {
        node: "u5-alkoxymerc",
        ideas: [
          {
            text: "No free cation ever forms, so alkoxymercuration-demercuration makes a Markovnikov ether with no rearrangement.",
            mark: "a Markovnikov ether",
            source: "u5-am-meet",
            quote: "Alkoxymercuration-demercuration makes a Markovnikov ether with no rearrangement, because the alcohol attacks the mercurinium ion where + charge sits best and no free cation ever forms.",
          },
          {
            text: "OR goes where H⁺ would put the cation, on the more substituted carbon. That carbon holds the partial + charge best.",
            mark: "the more substituted carbon",
            source: "u5-am-tert",
            quote: "The carbon with two methyls holds the partial + charge on the mercurinium ion best, so ethanol bonds there.",
          },
          {
            text: "Mercury holds both alkene carbons at once. That bridge is the reason to choose it.",
            draw: "bridge",
            mark: "That bridge",
            source: "u5-am-noshift",
            quote: "Mercury bridges both alkene carbons, so there is never a free cation for a methyl to shift toward.",
          },
        ],
        example: { source: "u5-am-acid", quote: "Acid-catalysed ether formation can rearrange because it makes a free cation. Alkoxymercuration cannot, since the mercurinium ion never becomes one." },
      },
      {
        node: "u5-cleavage",
        ideas: [
          {
            text: "The alcohol left by the first cut reacts again with more HX, so excess HX turns every alkyl C-O into C-X.",
            mark: "every alkyl C-O into C-X",
            source: "u5-cl-meet",
            quote: "Excess HX turns every alkyl C-O into C-X, because the alcohol made in the first cleavage reacts again with more HX.",
          },
          {
            text: "With one equivalent and no carbon that can hold a stable cation, cleavage follows SN2, so iodide goes to the smaller group.",
            mark: "iodide goes to the smaller group",
            source: "u5-cl-sn2",
            quote: "With one equivalent and no carbon that can hold a stable cation, cleavage follows SN2, so iodide goes to the smaller group.",
          },
          {
            text: "Once acid protonates the oxygen, a tertiary carbon on the ether can let go as a cation, and that SN1 route beats SN2, so look for it first.",
            draw: "cation",
            mark: "that SN1 route beats SN2",
            source: "u5-cl-sn1",
            quote: "Once acid protonates the oxygen, the bond to the tertiary carbon can break on its own and leave a tertiary cation.",
          },
        ],
        example: { source: "u5-cl-aryl", quote: "Aryl alkyl ethers cleave to a phenol and an alkyl halide. The aryl halide never forms, because the sp² ring carbon cannot be attacked from behind." },
      },
      {
        node: "u5-epoxidation",
        ideas: [
          {
            text: "Epoxidation is stereospecific. Both C-O bonds form at once, so the groups get no time to rotate and a cis alkene gives a cis epoxide.",
            mark: "stereospecific",
            source: "u5-ep-cis",
            quote: "Both C-O bonds form in the same instant, so there is no moment when the old C=C could rotate.",
          },
          {
            text: "A peracid hands a single O to both alkene carbons at once, which is why a C=C becomes an epoxide in one step.",
            source: "u5-ep-meet",
            quote: "The peracid hands one oxygen to both alkene carbons at the same moment, from one face.",
          },
          {
            text: "Halohydrin plus base is the second way into an epoxide, since the alkoxide pushes out the halide next door by an intramolecular SN2.",
            draw: "halohydrin",
            mark: "an intramolecular SN2",
            source: "u5-ep-halohydrin",
            quote: "The base makes an alkoxide, which pushes out the halide next door by an intramolecular SN2.",
          },
          {
            text: "Alkyl groups make a C=C richer in electrons. Given a choice, the peracid goes for the most substituted alkene first.",
            source: "u5-ep-select",
            quote: "Alkyl groups make a C=C richer in electrons, and the ring alkene carries three carbons to the side chain's two.",
          },
        ],
        example: { source: "u5-ep-cis", quote: "Both C-O bonds form at once on the same face, so the two methyls that were cis stay cis, which makes the product meso." },
      },
      {
        // 5 Dec 2026 (orgo2-dec04, owner default Q17): Sharpless as one short optional lesson off u5-epoxidation.
        node: "u5-sharpless",
        ideas: [
          {
            text: "Sharpless epoxidation needs an allylic alcohol: an OH on the carbon right next to a C=C.",
            mark: "allylic alcohol",
            source: "u5-sh-meet",
            quote: "Sharpless epoxidation works on allylic alcohols: an OH on the carbon right next to a C=C.",
          },
          {
            text: "The OH holds the titanium, so only the C=C next to the OH takes the O. A far C=C is left alone.",
            source: "u5-sh-geraniol",
            quote: "Sharpless epoxidation reacts only with the allylic C=C, the one next to the OH, because the OH holds the titanium beside it.",
          },
          {
            text: "mCPBA gives both mirror images 50:50. The chiral tartrate makes one face react faster, so one mirror image wins.",
            mark: "one mirror image wins",
            source: "u5-sh-vs-mcpba",
            quote: "The chiral tartrate makes one face react much faster, so one mirror image dominates.",
          },
        ],
        example: { source: "u5-sh-geraniol", quote: "Sharpless epoxidation reacts only with the allylic C=C, the one next to the OH, because the OH holds the titanium beside it." },
      },
    ],
    mistakes: [
      {
        mistake: "Letting a methyl shift during alkoxymercuration.",
        fix: "There is no cation to shift toward, so keep the skeleton as drawn.",
        source: "u5-am-noshift",
        quote: "Mercury bridges both alkene carbons, so there is never a free cation for a methyl to shift toward.",
      },
      {
        mistake: "Expecting an aryl halide from ether cleavage with HI.",
        fix: "The ring carbon cannot be attacked from behind, so the O stays on the ring as a phenol.",
        source: "u5-cl-aryl",
        quote: "The ring carbon is sp² and cannot be attacked from behind, so the O stays on the ring.",
      },
      {
        mistake: "Turning a cis alkene into a trans epoxide.",
        fix: "The old C=C never gets a chance to rotate, so draw the epoxide cis.",
        source: "u5-ep-cis",
        quote: "Both C-O bonds form in the same instant, so there is no moment when the old C=C could rotate.",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Epoxides and diols",
    optional: false,
    checkpoint: "u5-quiz-d",
    lessons: [
      {
        node: "u5-ep-base",
        ideas: [
          {
            text: "With no acid, crowding decides, so a basic opening is SN2 at the less substituted carbon.",
            mark: "the less substituted carbon",
            source: "u5-eb-meet",
            quote: "With no acid, nothing builds up + charge on the tertiary carbon, so methoxide has to get in by plain SN2.",
          },
          {
            text: "A Grignard opens an epoxide by SN2, so it goes to the less hindered carbon, which gives a two-carbon extension with an OH.",
            draw: "grignard",
            mark: "a two-carbon extension with an OH",
            source: "u5-eb-grignard",
            quote: "Seen from the Grignard's side, it gains a two-carbon piece with an OH on the far carbon.",
          },
          {
            text: "Only the carbon that gets attacked can invert, so find it first and check whether it is the stereocenter at all.",
            mark: "the carbon that gets attacked",
            source: "u5-eb-stereo",
            quote: "Only the carbon that gets attacked can invert, and methoxide goes for the CH₂, which is not a stereocentre.",
          },
        ],
        example: { source: "u5-eb-meet", quote: "With no acid, nothing builds up + charge on the tertiary carbon, so methoxide has to get in by plain SN2." },
      },
      {
        node: "u5-ep-acid",
        ideas: [
          {
            text: "Once acid protonates the O, the more substituted carbon carries the most + charge, and that is where the nucleophile goes in an acidic opening.",
            draw: "oxonium",
            mark: "the more substituted carbon",
            source: "u5-ea-meet",
            quote: "Once acid protonates the ring oxygen, the C-O bond to the tertiary carbon stretches and that carbon carries most of the + charge.",
          },
          {
            text: "The nucleophile comes in from the back, opposite the oxygen, so the two groups end up anti. On a ring, anti means trans.",
            source: "u5-ea-trans",
            quote: "The new OH and the old one finish on opposite faces, which on a ring means trans.",
          },
          {
            text: "Under acid, charge decides where the nucleophile goes. Under base, crowding does. That is why the same epoxide opens at opposite ends.",
            source: "u5-ea-conditions",
            quote: "Under acid the tertiary carbon wins because it holds the most charge. Under base methoxide goes to the open CH₂ because crowding decides there.",
          },
        ],
        example: { source: "u5-ea-meet", quote: "Once acid protonates the ring oxygen, the C-O bond to the tertiary carbon stretches and that carbon carries most of the + charge." },
      },
      {
        node: "u5-syn-diol",
        ideas: [
          {
            text: "Both oxygens arrive together through a cyclic osmate ester, so OsO₄ puts both OH on one face. That is syn dihydroxylation.",
            draw: "osmate",
            mark: "both OH on one face",
            source: "u5-sd-meet",
            quote: "OsO₄ grabs both alkene carbons at once from one side, forming a cyclic osmate ester, so both oxygens land on the face the osmium came from.",
          },
          {
            text: "Cold dilute KMnO₄ also gives the syn diol, through a cyclic ester of its own.",
            mark: "syn diol",
            source: "u5-sd-kmno4",
            quote: "Permanganate forms a cyclic manganate ester the way OsO₄ forms an osmate ester, and that ring hands both oxygens to one face.",
          },
          {
            text: "A trans alkene plus syn addition gives a chiral diol. The two faces react equally, so it comes out as the racemic pair.",
            draw: "trans",
            source: "u5-sd-e",
            quote: "Starting from the trans alkene, syn addition leaves the diol with no mirror plane, so it is chiral.",
          },
        ],
        example: { source: "u5-sd-z", quote: "A mirror plane runs through the middle of the molecule, and that makes it meso." },
      },
      {
        node: "u5-diol-cleave",
        ideas: [
          {
            text: "HIO₄ cuts the C-C bond between the two OH carbons, which splits a 1,2-diol into two carbonyls.",
            mark: "two carbonyls",
            source: "u5-dc-meet",
            quote: "Periodate bridges the two OH groups as a cyclic ester, then cuts the C-C bond between them.",
          },
          {
            text: "Periodate cleavage needs OH groups on adjacent carbons, because the two have to bridge to iodine as a cyclic ester.",
            draw: "ester",
            source: "u5-dc-which",
            quote: "Periodate has to grab both OH groups at once as a cyclic ester, which only works when they sit on neighbouring carbons.",
          },
          {
            text: "With an H a carbinol carbon becomes CHO, and without one it becomes a ketone, since an aldehyde needs an H on its C=O carbon.",
            mark: "without one it becomes a ketone",
            source: "u5-dc-keto-ald",
            quote: "C2 has an H, so it comes out of the cut as a CHO. C1 has a methyl in that spot instead and becomes a ketone",
          },
        ],
        example: { source: "u5-dc-keto-ald", quote: "The ring opens. C1, with its methyl, becomes a ketone while C2, with an H, becomes an aldehyde." },
      },
      {
        node: "u5-anti-diol",
        ideas: [
          {
            text: "Epoxidation then acid opening adds the two oxygens from opposite faces, since water opens the epoxide from the side away from its O. This is anti dihydroxylation.",
            draw: "epoxide",
            mark: "anti dihydroxylation",
            source: "u5-ad-meet",
            quote: "Water then opens the protonated epoxide from the other face, so the two OH groups finish on opposite sides of the ring.",
          },
          {
            text: "A cis alkene plus anti addition gives a chiral diol. Water can attack either epoxide carbon, so both enantiomers form.",
            source: "u5-ad-z",
            quote: "Water can open the cis epoxide at either carbon, and the two choices give mirror-image diols.",
          },
          {
            text: "Flip the alkene geometry and flip the mode, and the product comes out the same, since trans with anti and cis with syn both give meso.",
            source: "u5-ad-same",
            quote: "Flip the alkene geometry and flip the mode, and the product comes out the same, since trans with anti and cis with syn both give meso.",
          },
        ],
        example: { source: "u5-ad-e", quote: "Water can still open the epoxide at either carbon, but starting from the trans alkene both choices land on the same molecule." },
      },
      // DRAFT, 30 Nov 2026 (UNIT-5-PLAN u5-synthesis): the route lesson that closes the unit.
      {
        node: "u5-synthesis",
        ideas: [
          {
            text: "Work backwards from the target, one group at a time. Two OH on opposite faces is what opening an epoxide gives, and the epoxide comes from an alkene.",
            mark: "Work backwards",
            source: "u5-syn-worked",
            quote: "two OH on opposite faces is what opening an epoxide gives",
          },
          {
            text: "An OH cannot leave as it is, so a route usually starts by turning it into something that can react, such as an alkene.",
            source: "u5-syn-pretest",
            quote: "An OH cannot leave as it is, so the first step turns it into something that can react, here the alkene.",
          },
          {
            text: "More than one route can be right, as long as every step works and the last one ends at the target.",
            source: "u5-syn-ether-two",
            quote: "More than one route can be right.",
          },
          {
            text: "Write the reagents and the product of each step, with workup as its own step. A route needs no arrows.",
            source: "u5-syn-exam-rule",
            quote: "A synthesis answer lists the reagents and the product of each step, with workup as its own step.",
          },
        ],
        example: { source: "u5-syn-worked", quote: "Step 4: run it forwards, hot H₂SO₄, then mCPBA, then H₃O⁺." },
      },
    ],
    mistakes: [
      {
        mistake: "Putting the nucleophile on the same carbon under acid and under base.",
        fix: "Check for acid first. With acid it goes to the crowded carbon, and with base to the open one.",
        source: "u5-ea-conditions",
        quote: "Under acid the tertiary carbon wins because it holds the most charge. Under base methoxide goes to the open CH₂ because crowding decides there.",
      },
      {
        mistake: "Drawing a cis product from an epoxide opening on a ring.",
        fix: "Put the nucleophile on the face opposite the epoxide O. The product is trans.",
        source: "u5-eb-trans",
        quote: "Methoxide comes in on the face opposite the epoxide oxygen.",
      },
      {
        mistake: "Calling every butane-2,3-diol a racemate.",
        fix: "Pair geometry with mode. Cis with syn, or trans with anti, makes the two halves of the diol mirror images, so the product is meso.",
        source: "u5-sd-set-z",
        quote: "Pair the alkene geometry with the addition mode. Cis with syn, or trans with anti, gives meso, because those pairings set the two halves of the diol as mirror images.",
      },
    ],
  },
];

export const U5_GUIDE: UnitGuide = {
  unitId: "u5",
  intro:
    "This unit is about what an alcohol can become, and how ethers and epoxides are made and opened. Several of these reactions set the stereochemistry, so watch which face each group ends up on.",
  stages: STAGES,
  examples: U5_GUIDE_EXAMPLES,
  placeholder: true,
};
