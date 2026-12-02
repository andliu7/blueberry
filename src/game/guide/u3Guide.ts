/**
 * Unit 3's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 3 pool entry (or a lesson MCQ), and `quote`, words
 * copied exactly from that entry's explanation or its correct option.
 * test/guideU3.test.ts fails a quote the source does not contain, and an idea
 * whose source is not in its own lesson. The `text`, `mistake` and `fix` lines
 * are plain paraphrases of those quotes, nothing more.
 *
 * Side quests sit in the stage of the lesson they branch from, straight after
 * it, so a student meets them beside it. The drawings are generated:
 * u3Guide.figures.ts, by scripts/guide_u3.py. This file is loaded only when a
 * student opens the Unit 3 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U3_GUIDE_EXAMPLES } from "./u3Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Why the ring attacks, and where",
    optional: false,
    checkpoint: "u3-quiz-a",
    lessons: [
      {
        node: "u3-arenium",
        ideas: [
          {
            text: "The sigma complex spreads its + over three carbons, the two ortho to the sp³ carbon and the one para to it, because the + moves two carbons at a time along the ring's C=C bonds.",
            mark: "ortho to the sp³ carbon and the one para to it",
            source: "u3-aren-meet-where",
            quote: "The arenium (sigma complex) cation spreads its + over three carbons, the two ortho to the sp3 carbon and the one para to it. The + moves along the ring's C=C bonds two carbons at a time, so it never lands on a meta carbon.",
          },
          {
            text: "One sp³ carbon breaks the ring's loop of p orbitals, so the sigma complex is not aromatic.",
            source: "u3-aren-sp3",
            quote: "One sp3 carbon breaks the ring's loop of p orbitals, so the sigma complex is not aromatic.",
          },
          {
            text: "A base takes the H⁺ off the sp³ carbon and the ring is aromatic again. Losing H⁺ beats adding bromide because it gets the aromatic stabilisation back.",
            mark: "it gets the aromatic stabilisation back",
            source: "u3-aren-rearom",
            quote: "A base takes the H+ off the sp3 carbon and the ring is aromatic again. Bromide could add instead, but that leaves a nonaromatic diene, so losing H+ wins because it gets the aromatic stabilisation back.",
          },
          {
            text: "Substitution keeps the aromatic ring and addition would destroy it, which is why EAS is substitution.",
            mark: "addition would destroy it",
            source: "u3-aren-which",
            quote: "Substitution keeps the aromatic ring and addition would destroy it, which is why EAS is substitution.",
          },
        ],
        example: {
          source: "u3-aren-rearom",
          quote: "Losing that H+ puts its bond pair back into the ring. With six pi electrons on six sp2 carbons the ring is aromatic again, and the product is bromobenzene.",
        },
      },
      {
        node: "u3-directing",
        ideas: [
          {
            text: "A lone pair on the first atom makes a group an o/p director and an activator, because oxygen's lone pair stabilises the sigma complex.",
            mark: "o/p director and an activator",
            source: "u3-dir-phenol",
            quote: "OH is an o/p director and a strong activator because oxygen's lone pair stabilises the sigma complex.",
          },
          {
            text: "Alkyl groups are o/p directors and weak activators, because ortho or para attack puts the + on the carbon carrying the alkyl group, a more substituted cation.",
            mark: "o/p directors and weak activators",
            source: "u3-dir-ethyl",
            quote: "Alkyl groups are o/p directors and weak activators. Ortho or para attack puts the + on the carbon carrying the alkyl group, which makes a more substituted cation.",
          },
          {
            text: "Halogens deactivate the ring but direct o/p, because induction sets the rate and the lone pair sets the position.",
            mark: "induction sets the rate and the lone pair sets the position",
            source: "u3-dir-bromo",
            quote: "Halogens deactivate the ring but direct o/p, because induction sets the rate and the lone pair sets the position.",
          },
          {
            text: "A multiple bond to N on the first atom withdraws electrons. Ortho or para attack would put the + next to it, so meta wins.",
            mark: "meta wins",
            source: "u3-dir-cn",
            quote: "C triple bond N on the first atom withdraws electrons. Ortho or para attack would put the + next to it, so meta wins.",
          },
        ],
        example: {
          source: "u3-dir-compete",
          quote: "When two groups disagree, the stronger activator decides. OMe beats CH3 because a lone pair helps the sigma complex more than an alkyl group does, so Br goes ortho to the OMe.",
        },
      },
      {
        node: "u3-activation",
        ideas: [
          {
            text: "A lone pair on the first atom adds a form to ortho and para attack, so the cation is steadier and the ring is faster.",
            mark: "the ring is faster",
            source: "u3-dir-why-fast",
            quote: "A group with a lone pair on its first atom adds a form to ortho and para attack, so those cations are steadier and the ring is faster.",
          },
          {
            text: "Rate follows the tier of the group on the ring, from donors at the top down to withdrawers at the bottom.",
            mark: "from donors at the top down to withdrawers at the bottom",
            source: "u3-dir-ladder-rate",
            quote: "Rate follows the tier of the group on the ring, from donors at the top down to withdrawers at the bottom",
          },
          {
            text: "Direction and speed are two questions. A halogen's lone pair picks the position, while its pull makes the ring slower than benzene.",
            mark: "two questions",
            source: "u3-act-slip-halo",
            quote: "Direction and speed are two questions.",
          },
        ],
        example: {
          source: "u3-act-draw-compete",
          quote: "When two rings compete for one portion of electrophile, the ring in the faster tier reacts. Plain benzene is one tier above a halogen ring, so bromobenzene forms.",
        },
      },
      {
        node: "u3-two-groups",
        ideas: [
          {
            text: "When two groups disagree, the group in the faster tier wins, because it lowers the barrier to its own sites the most.",
            mark: "the group in the faster tier wins",
            source: "u3-two-alkyl-halo",
            quote: "When two groups disagree, the group in the faster tier wins, because it lowers the barrier to its own sites the most.",
          },
          {
            text: "Often the two groups agree, and the new group goes to the carbons both point at.",
            mark: "agree",
            source: "u3-dir-agree",
            quote: "Here the two groups agree.",
          },
          {
            text: "Two groups do not always give a mixture. When both point at one carbon, one product forms.",
            mark: "do not always give a mixture",
            source: "u3-two-one-site",
            quote: "Two groups do not always give a mixture.",
          },
        ],
        example: {
          source: "u3-two-alkyl-halo",
          quote: "When two groups disagree, the group in the faster tier wins, because it lowers the barrier to its own sites the most.",
        },
      },
      {
        node: "u3-hetero-eas",
        ideas: [
          {
            text: "Pyrrole reacts at C2, because that cation has three forms and attack at C3 gives only two.",
            mark: "three forms",
            source: "u3-het-why-site",
            quote: "Attack at C2 gives a cation with three forms, while C3 gives two.",
          },
          {
            text: "Pyrrole's N shares its lone pair, so its form with the + on N keeps every atom an octet.",
            mark: "every atom an octet",
            source: "u3-het-n-form",
            quote: "every atom in that form has an octet",
          },
          {
            text: "Pyridine reacts at C3, the one attack that keeps the + off its N.",
            mark: "keeps the + off its N",
            source: "u3-het-pyridine",
            quote: "Only C3 attack keeps the + off pyridine's N, so C3 is the least bad site.",
          },
        ],
        example: { source: "u3-het-why-site", quote: "Attack at C2 gives a cation with three forms, while C3 gives two." },
      },
    ],
    mistakes: [
      {
        mistake: "Adding Br₂ across the ring, as with an alkene.",
        fix: "Lose H⁺ instead, because adding bromide would leave a nonaromatic diene.",
        source: "u3-aren-rearom",
        quote: "Bromide could add instead, but that leaves a nonaromatic diene",
      },
      {
        mistake: "Putting the + on the sp³ carbon in a sigma complex form.",
        fix: "The + walks around the five sp² carbons, so the sp³ carbon never carries it.",
        source: "u3-aren-count",
        quote: "There are three forms because the + walks ortho, para, ortho around the five sp2 carbons. The sp3 carbon never carries it.",
      },
      {
        mistake: "Calling a halogen a meta director because it deactivates.",
        fix: "Halogens deactivate, yet their lone pair still gives ortho or para attack an extra form, so they direct o/p.",
        source: "u3-nit-chloro",
        quote: "Chlorine deactivates the ring, yet ortho or para attack still gets an extra form from its lone pair.",
      },
      {
        mistake: "Letting the weaker activator decide when two groups disagree.",
        fix: "The stronger activator decides. A lone pair helps the sigma complex more than an alkyl group, so OMe beats CH₃.",
        source: "u3-dir-compete",
        quote: "OMe beats CH3 because a lone pair helps the sigma complex more than an alkyl group does",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Making the electrophile",
    optional: false,
    checkpoint: "u3-quiz-b",
    lessons: [
      {
        node: "u3-halo",
        ideas: [
          {
            text: "Br₂ and FeBr₃ swap one ring C-H for C-Br and the ring stays aromatic, because adding across the ring would cost it its aromaticity.",
            mark: "the ring stays aromatic",
            source: "u3-halo-meet",
            quote: "One C-H becomes C-Br and the ring stays aromatic. It substitutes rather than adds because addition would cost the ring its aromaticity.",
          },
          {
            text: "The Lewis acid carries the same halogen, so it cannot scramble the product.",
            source: "u3-halo-cl",
            quote: "The Lewis acid carries the same halogen so it cannot scramble the product.",
          },
          {
            text: "NO₂ withdraws electrons and directs meta, because only meta attack keeps the + away from the carbon bonded to N⁺.",
            mark: "directs meta",
            source: "u3-halo-nitro",
            quote: "NO2 withdraws electrons and directs meta, because only meta attack keeps the + away from the carbon bonded to N+.",
          },
        ],
        example: { source: "u3-halo-tol-out", quote: "CH3 directs ortho and para, because only those attacks give a tertiary cation form beside the CH3. Both of those products form, and meta is the minor one." },
      },
      {
        node: "u3-nitration",
        ideas: [
          {
            text: "The nitronium ion, NO₂⁺, is the electrophile, because its positive, electron-poor nitrogen is something the ring's pi electrons can attack.",
            mark: "NO₂⁺",
            source: "u3-nit-electrophile",
            quote: "The nitronium ion, NO2+, is the electrophile. Its nitrogen is positive and short of electrons, so the ring's pi electrons can attack it.",
          },
          {
            text: "Nitration puts NO₂ on the ring, and benzene gives nitrobenzene. The acid mixture makes NO₂⁺, which is the electrophile the ring attacks.",
            mark: "benzene gives nitrobenzene",
            source: "u3-nit-meet",
            quote: "Nitration puts NO2 on the ring, and benzene gives nitrobenzene. The acid mixture makes NO2+, which is the electrophile the ring attacks.",
          },
          {
            text: "A nitro group deactivates, so the reaction stops at one under mild conditions.",
            source: "u3-nit-stop",
            quote: "A nitro group is a deactivator, so the mononitro product is less reactive than benzene and the reaction stops at one.",
          },
        ],
        example: { source: "u3-nit-ester", quote: "Because the ester carbonyl is a withdrawer, nitration goes meta and gives methyl 3-nitrobenzoate." },
      },
      {
        node: "u3-sulfo",
        ideas: [
          {
            text: "Sulfonation runs backwards in hot dilute acid, which means it is reversible.",
            mark: "it is reversible",
            source: "u3-sul-reverse",
            quote: "This is desulfonation, and it shows sulfonation is reversible, because lots of water and heat can push the equilibrium back toward benzene.",
          },
          {
            text: "Sulfonation puts SO₃H on the ring through a new C-S bond, since SO₃ is the electrophile and the ring bonds to its sulfur.",
            mark: "a new C-S bond",
            source: "u3-sul-meet",
            quote: "Sulfonation puts SO3H on the ring through a new C-S bond. SO3 is the electrophile, so the ring bonds to its sulfur and all three oxygens stay on S.",
          },
          {
            text: "SO₃H is a meta director and a deactivator, because its sulfur carries two S=O bonds and o/p attack would put a + beside that electron-poor atom.",
            mark: "a meta director and a deactivator",
            source: "u3-sul-directs",
            quote: "SO3H is a meta director and a deactivator, the same class as NO2. Its sulfur carries two S=O bonds, so ortho or para attack would park a + on the carbon bonded to that electron-poor atom.",
          },
        ],
        example: { source: "u3-sul-reverse", quote: "Hot dilute acid takes the SO3H off and puts H back." },
      },
      {
        node: "u3-fc-alkyl",
        ideas: [
          {
            text: "The cation shifts first because a more substituted cation is more stable, so the ring bonds to the shifted carbon.",
            mark: "the shifted carbon",
            source: "u3-alk-propyl",
            quote: "The cation from 1-chloropropane ends up secondary after a hydride shift, and the ring bonds to that carbon. It shifts because a secondary cation is more stable than a primary one, and the shift comes before the cation bonds.",
          },
          {
            text: "Each alkyl group activates the ring, so the product outcompetes benzene. This is polyalkylation.",
            mark: "polyalkylation",
            source: "u3-alk-poly",
            quote: "Because each alkyl group activates the ring, the product outcompetes benzene. This is polyalkylation",
          },
          {
            text: "When the next carbon has no H, a methyl shifts instead, so the cation still becomes tertiary.",
            mark: "a methyl shifts instead",
            source: "u3-alk-neopentyl",
            quote: "The neighbouring carbon has no H, so a methyl shifts instead. That makes the cation tertiary",
          },
        ],
        example: { source: "u3-alk-propyl", quote: "The primary cation takes a hydride from the next carbon and becomes secondary." },
      },
      {
        node: "u3-fc-acyl",
        ideas: [
          {
            text: "The acylium ion is the electrophile, which AlCl₃ makes by pulling off the Cl. Its form with C≡O⁺ is why it never rearranges.",
            mark: "never rearranges",
            source: "u3-acyl-ion",
            quote: "is the electrophile, which AlCl3 makes by pulling the Cl off acetyl chloride. Its resonance form with C triple bond O+ is why it never rearranges.",
          },
          {
            text: "The aryl ketone is a deactivated ring, so acylation stops at one.",
            source: "u3-acyl-once",
            quote: "The aryl ketone is a deactivated ring, so acylation stops at one.",
          },
          {
            text: "Friedel-Crafts reactions fail on rings carrying a strong withdrawer such as NO₂, because the ring is too electron poor to attack the cation.",
            mark: "fail on rings carrying a strong withdrawer",
            source: "u3-acyl-fails",
            quote: "Friedel-Crafts acylation and alkylation fail on rings carrying a strong withdrawer such as NO2. The nitro group leaves the ring too electron poor to attack the cation at all",
          },
        ],
        example: {
          source: "u3-acyl-norearr",
          quote: "Because the acylium ion cannot rearrange, the three-carbon chain arrives straight, attached through its C=O carbon.",
        },
      },
      {
        node: "u3-gk",
        ideas: [
          {
            text: "Gattermann-Koch puts CHO on the ring. It is acylation with the smallest acyl group, H-C=O.",
            mark: "CHO",
            source: "u3-gk-meet",
            quote: "Gattermann-Koch formylation puts CHO on the ring. It is the acylation you know, with the smallest acyl group, H-C=O.",
          },
          {
            text: "CO brings one carbon, the C of the CHO.",
            mark: "one carbon",
            source: "u3-gk-carbon",
            quote: "Formylation adds one carbon, the C of the CHO.",
          },
          {
            text: "Once CHO is on, it sends the next group meta.",
            mark: "meta",
            source: "u3-gk-next",
            quote: "CHO is a meta director, so the next group goes meta to it.",
          },
        ],
        example: { source: "u3-gk-toluene", quote: "The ring's group still decides the position. CH3 is an o/p director, so the CHO lands ortho or para to it." },
      },
    ],
    mistakes: [
      {
        mistake: "Brominating the side chain with Br₂ and FeBr₃.",
        fix: "A Lewis acid makes an electrophile, so Br goes on the ring. The benzylic C-H needs radical conditions.",
        source: "u3-halo-vs-nbs",
        quote: "A Lewis acid makes an electrophile, so the ring's pi electrons attack it and Br lands o/p to CH3. The benzylic C-H needs radical conditions instead.",
      },
      {
        mistake: "Expecting one alkylation and then a stop.",
        fix: "Each alkyl group activates the ring, so the product reacts again. That is polyalkylation.",
        source: "u3-alk-poly",
        quote: "Because each alkyl group activates the ring, the product outcompetes benzene. This is polyalkylation",
      },
      {
        mistake: "Running Friedel-Crafts on nitrobenzene.",
        fix: "Friedel-Crafts fails on strongly deactivated rings, so nitrobenzene comes back unchanged.",
        source: "u3-acyl-fails",
        quote: "Friedel-Crafts reactions fail on strongly deactivated rings, so nitrobenzene comes back unchanged.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Changing a group once it is on",
    optional: false,
    checkpoint: "u3-quiz-c",
    lessons: [
      {
        node: "u3-nitro-red",
        ideas: [
          {
            text: "Nitro reduction turns each ArNO₂ into ArNH₂ and changes nothing else on the ring, so 1-methyl-3-nitrobenzene gives 3-methylaniline.",
            mark: "ArNH₂",
            source: "u3-nred-mnt",
            quote: "Nitro reduction turns each ArNO2 into ArNH2 and changes nothing else on the ring, so 1-methyl-3-nitrobenzene gives 3-methylaniline.",
          },
          {
            text: "Reducing NO₂ to NH₂ flips the ring from a meta deactivator to an o/p activator, because the N goes from carrying a + to carrying a lone pair.",
            mark: "from a meta deactivator to an o/p activator",
            source: "u3-nred-flip",
            quote: "Reducing NO2 to NH2 flips the ring from a meta deactivator to an o/p activator. The N on the ring goes from carrying a + to carrying a lone pair, so it stops pulling and starts giving.",
          },
          {
            text: "Taking oxygen out and putting hydrogen in is a reduction.",
            mark: "a reduction",
            source: "u3-nred-formula",
            quote: "takes oxygen out and puts hydrogen in, which is a reduction.",
          },
        ],
        example: { source: "u3-nred-mnt", quote: "The methyl has nothing to reduce, so the ring keeps its 1,3 pattern." },
      },
      {
        node: "u3-c-to-ch2",
        ideas: [
          {
            text: "Acylate first and then reduce. The acyl group goes on straight, because an acylium ion cannot rearrange, and C=O then becomes CH₂.",
            mark: "C=O then becomes CH₂",
            source: "u3-ch2-why",
            quote: "The acyl group goes on straight and C=O becomes CH2, because an acylium ion cannot rearrange.",
          },
          {
            text: "Reducing the ketone flips the director from acyl (meta, deactivating) to alkyl (o/p, activating), because the first carbon loses its C=O.",
            mark: "from acyl (meta, deactivating) to alkyl (o/p, activating)",
            source: "u3-ch2-flip",
            quote: "Reducing the ketone flips the director from acyl (meta, deactivating) to alkyl (o/p, activating), because the first carbon loses its C=O and becomes a plain alkyl carbon.",
          },
          {
            text: "Wolff-Kishner and Clemmensen give the same CH₂ product, since both remove the carbonyl oxygen. One runs in base and the other in acid.",
            mark: "One runs in base and the other in acid",
            source: "u3-ch2-wk",
            quote: "Wolff-Kishner and Clemmensen give the same CH2 product, since both remove the carbonyl oxygen completely. One runs in base and the other in acid.",
          },
        ],
        example: { source: "u3-ch2-meet", quote: "Clemmensen (or Wolff-Kishner) turns the aryl ketone's C=O into CH2" },
      },
      {
        node: "u3-birch",
        ideas: [
          {
            text: "Birch reduction adds H to two para carbons and leaves a nonconjugated 1,4-diene. Only two H go on, so two C=C remain with an sp³ carbon between them on each side.",
            mark: "a nonconjugated 1,4-diene",
            source: "u3-bir-meet",
            quote: "Birch reduction adds H to two para carbons and leaves a nonconjugated 1,4-diene. Only two H go on, so two C=C remain, with an sp3 carbon on each side between them.",
          },
          {
            text: "A donor's carbon stays on a C=C, so the sp³ carbons land ortho and meta to it.",
            mark: "stays on a C=C",
            source: "u3-bir-anisole",
            quote: "OMe is a donor, so its carbon stays on a C=C. The two sp3 carbons land ortho and meta to it",
          },
          {
            text: "The Birch product has isolated C=C bonds and no aromaticity, because two sp³ carbons break the ring's p orbital loop.",
            mark: "isolated C=C bonds and no aromaticity",
            source: "u3-bir-conj",
            quote: "The Birch product has isolated C=C bonds and no aromaticity. Two sp3 carbons break the ring's p orbital loop, so the pi bonds cannot share one system.",
          },
        ],
        example: { source: "u3-bir-acid", quote: "COOH is a withdrawer, so its carbon goes sp3 and the C=C bonds sit away from it." },
      },
      {
        node: "u3-benzylic-ox",
        ideas: [
          {
            text: "Every side chain with a benzylic H is cut back to COOH, so ethylbenzene ends up as benzoic acid. A side chain with no benzylic H survives.",
            mark: "cut back to COOH",
            source: "u3-box-ethyl",
            quote: "Every side chain with a benzylic H is cut back to COOH, while a side chain with no benzylic H survives. Ethylbenzene's CH2 is benzylic, so the chain shrinks to one carbon and you get benzoic acid.",
          },
          {
            text: "Oxidising CH₃ to COOH flips o/p to meta, because COOH has a C=O on its first carbon.",
            mark: "flips o/p to meta",
            source: "u3-box-flip",
            quote: "Oxidising CH3 to COOH flips o/p to meta. COOH has a C=O on its first carbon, so it withdraws where CH3 donated.",
          },
        ],
        example: {
          source: "u3-box-tbu",
          quote: "The CH3 has benzylic H and becomes COOH. The tert-butyl carbon bonded to the ring has no H, so it survives.",
        },
      },
      {
        node: "u3-benzylic-br",
        ideas: [
          {
            text: "NBS and light brominate the benzylic carbon, the sp³ carbon bonded to the ring, because the ring stabilises the radical there.",
            mark: "the benzylic carbon",
            source: "u3-bbr-meet",
            quote: "NBS and light brominate the benzylic carbon, the sp3 carbon bonded to the ring, whose radical the ring stabilises.",
          },
          {
            text: "When the carbon bonded to the ring has no H, the radical has nothing to take, so with no benzylic H there is no benzylic bromination.",
            mark: "no benzylic bromination",
            source: "u3-bbr-tbu",
            quote: "The carbon bonded to the ring carries three CH3 groups and no H, so the radical has nothing to take. With no benzylic H there is no benzylic bromination.",
          },
        ],
        example: { source: "u3-bbr-ethyl", quote: "Only the CH2 next to the ring is benzylic. Br goes there because the ring stabilises its radical." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting a straight chain from Friedel-Crafts alkylation with 1-chloropropane.",
        fix: "Acylate first and then reduce. Direct alkylation gives mainly isopropylbenzene, since its primary cation shifts first.",
        source: "u3-ch2-why",
        quote: "Direct alkylation gives mainly isopropylbenzene, since its primary cation shifts to secondary first.",
      },
      {
        mistake: "Keeping NO₂'s meta pattern after it is reduced to NH₂.",
        fix: "The N now carries a lone pair, so the ring is an o/p activator.",
        source: "u3-nred-flip",
        quote: "Reducing NO2 to NH2 flips the ring from a meta deactivator to an o/p activator.",
      },
      {
        mistake: "Oxidising a tert-butyl group with KMnO₄.",
        fix: "A tert-butyl group has no benzylic H, so it survives KMnO₄.",
        source: "u3-box-tbu-alone",
        quote: "A tert-butyl group survives KMnO4 because it has no benzylic H.",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Order of operations",
    optional: false,
    checkpoint: "u3-quiz-d",
    lessons: [
      {
        node: "u3-sequencing",
        ideas: [
          {
            text: "Put the group that directs where you need on first. NO₂ is a meta director, so nitrating first sends a bromine meta.",
            mark: "on first",
            source: "u3-seq-mbr",
            quote: "Put the group that directs where you need on first. NO2 is a meta director, so nitrating first sends the bromine meta",
          },
          {
            text: "Reduce NO₂ to NH₂ last, because NH₂ is an o/p director and would steer every step after it.",
            mark: "last",
            source: "u3-seq-mbra",
            quote: "Reduce NO2 to NH2 last, because NH2 is an o/p director",
          },
          {
            text: "Do the Friedel-Crafts step before any strong withdrawer goes on, because Friedel-Crafts fails once NO₂ is on the ring.",
            mark: "before any strong withdrawer goes on",
            source: "u3-seq-acyl-first",
            quote: "Acylate first and nitrate second, because Friedel-Crafts fails once NO2 is on the ring. Do the Friedel-Crafts step before any strong withdrawer goes on.",
          },
        ],
        example: { source: "u3-seq-mbr", quote: "Put the group that directs where you need on first." },
      },
      {
        node: "u3-blocking",
        ideas: [
          {
            text: "A blocking group must come off at the end. SO₃H qualifies because sulfonation is reversible, and nitration is not.",
            mark: "must come off at the end",
            source: "u3-blk-why-so3h",
            quote: "A blocking group must come off at the end. SO3H qualifies because sulfonation is reversible. Nitration is not",
          },
          {
            text: "With para blocked, CH₃ steers bromine ortho, and SO₃H agrees because that carbon is meta to it.",
            source: "u3-blk-step2",
            quote: "With para blocked, CH3 steers bromine ortho, and SO3H agrees because that carbon is meta to it.",
          },
          {
            text: "Hot dilute acid reverses sulfonation and concentrated SO₃ drives it forward, because both act on one equilibrium.",
            mark: "concentrated SO₃ drives it forward",
            source: "u3-blk-remove",
            quote: "Hot dilute acid reverses sulfonation and concentrated SO3 drives it forward, because both act on one equilibrium.",
          },
        ],
        example: { source: "u3-blk-anisole", quote: "Taking SO3H off at the end leaves the pure ortho product." },
      },
      {
        node: "u3-seq-flip",
        ideas: [
          {
            text: "Oxidation and reduction change the first atom on the ring, and with it the class.",
            mark: "and with it the class",
            source: "u3-flip-which",
            quote: "Oxidation and reduction change the first atom on the ring, and with it the class.",
          },
          {
            text: "Direct while the group still points the right way, then flip it.",
            mark: "still points the right way",
            source: "u3-flip-slip-oxfirst",
            quote: "Direct while the group still points the right way.",
          },
          {
            text: "CH₃ sends NO₂ para, so nitrate first and let KMnO₄ make the COOH after.",
            mark: "nitrate first",
            source: "u3-seq-pnba",
            quote: "CH3 sends NO2 para, so nitrate first, then let KMnO4 turn the CH3 into COOH.",
          },
        ],
        example: {
          source: "u3-flip-draw-mcba",
          quote: "The oxidation comes first, so the bromine meets COOH, a meta director, and goes meta. Brominating first would have given the para acid instead.",
        },
      },
      {
        node: "u3-synthesis",
        ideas: [
          {
            text: "A straight chain needs acylate, then reduce, because the acyl group cannot rearrange on the way in.",
            mark: "acylate, then reduce",
            source: "u3-syn-butyl",
            quote: "A straight chain needs acylate, then reduce. The acyl group cannot rearrange on the way in",
          },
          {
            text: "Matching the formula is not enough, because the isomer must match too.",
            mark: "the isomer must match too",
            source: "u3-syn-isomer",
            quote: "Matching the formula is not enough, because the isomer must match too.",
          },
          {
            text: "A synthesis answer lists the reagents and the product of each step, with no mechanism.",
            mark: "the reagents and the product of each step",
            source: "u3-syn-exam-rule",
            quote: "A synthesis answer lists the reagents and the product of each step.",
          },
        ],
        example: { source: "u3-syn-butyl", quote: "A straight chain needs acylate, then reduce." },
      },
    ],
    mistakes: [
      {
        mistake: "Brominating toluene and expecting the ortho product alone.",
        fix: "CH₃ directs to both ortho and para, so both form. Block para to get ortho cleanly.",
        source: "u3-blk-without",
        quote: "Toluene alone gives ortho and para together, because CH3 directs to both. Blocking para is how you get the ortho product cleanly.",
      },
      {
        mistake: "Using NO₂ as a blocking group.",
        fix: "Reducing NO₂ leaves NH₂ on the ring, so it never comes off.",
        source: "u3-blk-why-so3h",
        quote: "Nitration has no reverse step; reducing NO2 only turns it into NH2, which stays on the ring.",
      },
      {
        mistake: "Oxidising CH₃ to COOH before nitrating when the target is para.",
        fix: "COOH directs meta. Nitrate first while CH₃ points para, then oxidise.",
        source: "u3-seq-pnba",
        quote: "CH3 sends the nitro group para (and ortho), then KMnO4 turns CH3 into COOH.",
      },
    ],
  },
];

export const U3_GUIDE: UnitGuide = {
  unitId: "u3",
  intro:
    "How an electrophile replaces an H on a benzene ring: the sigma complex, where each group sends the next one, the five reactions, and how to order steps to reach a target. Read a stage before its lessons, or come back when one trips you up.",
  stages: STAGES,
  examples: U3_GUIDE_EXAMPLES,
  placeholder: true,
};
