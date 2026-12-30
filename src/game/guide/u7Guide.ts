/**
 * Unit 7's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 7 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU7.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases of
 * those quotes, nothing more.
 *
 * Every idea carries `mark`, the words its flashcard hides (scripts/section_decks.py).
 *
 * Side quests sit in the stage of the lesson they branch from, so a student
 * meets them beside it. Since 30 Nov 2026 the four stages are UNIT-7-PLAN's,
 * in its order, each closed by its section quiz (u7-quiz-a to -d). The drawings are generated: u7Guide.figures.ts, by
 * scripts/guide_u7.py. This file is loaded only when a student opens the
 * Unit 7 guide (index.ts).
 */
import { hrefForWheel } from "../app/routes";
import type { GuideStage, UnitGuide } from "./types";
import { U7_GUIDE_EXAMPLES } from "./u7Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Grignards, hydrides and faces",
    optional: false,
    checkpoint: "u7-quiz-a",
    lessons: [
      {
        node: "u7-mechanism",
        ideas: [
          {
            text: "The carbonyl carbon is partly positive, because oxygen pulls the C=O electrons toward itself. That carbon is where a nucleophile bonds.",
            mark: "partly positive",
            source: "u7-mech-meet",
            quote: "Because oxygen pulls the shared C=O electrons toward itself, the carbon is left partly positive, and that electron-poor carbon is where an electron-rich nucleophile bonds.",
          },
          {
            text: "Addition stops at the alkoxide. Nothing in the flask can protonate the oxygen until acid goes in, and that is a separate workup step.",
            mark: "the alkoxide",
            source: "u7-mech-alkoxide",
            quote: "The oxygen stays negative until a separate workup step, because a Grignard flask has nothing that can give it a proton.",
          },
          {
            text: "Alkyl groups feed electron density to the carbonyl carbon and crowd it. Methanal has none, so it reacts fastest; ethanal, with one, is slower, and propanone, with two, is slower still.",
            draw: "trio",
            mark: "it reacts fastest",
            source: "u7-mech-reactive",
            quote: "Every alkyl group on the carbonyl carbon feeds it electron density. It also gets in the nucleophile's way. Methanal has none, ethanal has one and propanone has two, which is why the rates fall in that order.",
          },
          {
            text: "A nucleophile can reach a flat carbonyl from either face. Nothing chiral in the flask favors one face, so a new stereocenter comes out as a racemate, equal amounts of both enantiomers.",
            mark: "a racemate",
            source: "u7-mech-racemic",
            quote: "A flat carbonyl carbon has two faces and the ethyl reaches both equally well. With nothing chiral in the flask to tip the balance, the two enantiomers come out in equal amounts",
          },
        ],
        example: { source: "u7-mech-workup", quote: "Workup only adds a proton to the negative oxygen." },
      },
      {
        node: "u7-naming",
        ideas: [
          {
            text: "Read the ending first. -al means an aldehyde, with its C=O at the end of the chain, and the stem says how many carbons the chain has.",
            draw: "al",
            mark: "Read the ending first",
            source: "u7-nm-al",
            quote: "Read the ending first. The -al ending means an aldehyde, so the C=O sits at the end of the chain, and pentan- says the chain has five carbons.",
          },
          {
            text: "-one means a ketone, a C=O with carbon on both sides, and its number says which carbon holds it.",
            mark: "a ketone",
            source: "u7-nm-one",
            quote: "The -one ending means a ketone, a C=O with carbon on both sides.",
          },
          {
            text: "An aldehyde's C=O carbon is always C1, so the name carries no number for it. A ketone can move along the chain, so its number is written.",
            mark: "always C1",
            source: "u7-nm-why-number",
            quote: "An aldehyde's C=O carbon has an H and only one carbon neighbour, so it is always the chain end, C1, and needs no number.",
          },
          {
            text: "Number from the end that gives the group in the ending the lowest number. Branches like methyl take what is left.",
            mark: "the lowest number",
            source: "u7-nm-branch",
            quote: "The group in the ending sets the numbering, so count from the end that gives the C=O the lowest number, C2. The methyl then takes what is left, C4.",
          },
          {
            text: "Only one group gets the ending. An aldehyde outranks a ketone, so beside an aldehyde the ketone is written oxo, with its number, in front.",
            draw: "oxo",
            mark: "oxo",
            source: "u7-nm-oxo",
            quote: "Only one group gets the ending. The aldehyde outranks the ketone, so the name ends in -al, the aldehyde carbon is C1, and the ketone is written oxo in front with its number, 5.",
          },
        ],
        example: { source: "u7-nm-branch", quote: "count from the end that gives the C=O the lowest number, C2. The methyl then takes what is left, C4." },
      },
      {
        node: "u7-grignard",
        ideas: [
          {
            text: "A Grignard adds one carbon group to the carbonyl carbon. Methanal gives a primary alcohol, other aldehydes a secondary one, a ketone a tertiary one, and CO₂ a carboxylic acid.",
            draw: "classes",
            mark: "a ketone a tertiary one",
            source: "u7-grg-match",
            quote: "Count the groups already on the carbonyl carbon, because the Grignard adds one more. Methanal gives a primary alcohol, any other aldehyde a secondary one, a ketone a tertiary one and CO₂ a carboxylic acid.",
          },
          {
            text: "A Grignard is a strong base as well as a nucleophile, so an O-H or N-H in the molecule uses it up before it can add.",
            mark: "a strong base",
            source: "u7-grg-proton",
            quote: "A Grignard is a strong base as well as a nucleophile",
          },
          {
            text: "Working backwards from a tertiary alcohol, any of its three groups could have been the Grignard, since the other two can sit on the ketone.",
            mark: "any of its three groups",
            source: "u7-grg-retro",
            quote: "Any of the three groups on the alcohol carbon could have come from the Grignard, with the other two on the ketone.",
          },
        ],
        example: { source: "u7-grg-ket", quote: "With three carbon groups on the OH carbon, the alcohol is tertiary." },
      },
      {
        node: "u7-hydride",
        ideas: [
          {
            text: "NaBH₄ reduces ketones and aldehydes but not esters. An ester's OR group shares a lone pair with its C=O, which makes that carbon a poorer electrophile.",
            mark: "but not esters",
            source: "u7-hdr-nabh4-ester",
            quote: "the ester's OR group shares a lone pair with its C=O, which makes that carbon too poor an electrophile for NaBH₄.",
          },
          {
            text: "LiAlH₄ is strong enough to reduce an ester too, which takes its carbon all the way down to CH₂OH.",
            draw: "both",
            mark: "strong enough to reduce an ester too",
            source: "u7-hdr-lah-ester",
            quote: "LiAlH₄ reduces esters as well as ketones. That means the ketone becomes CH-OH and the ester carbon CH₂OH.",
          },
          {
            text: "A ketone carbon already holds two carbon groups, so when hydride adds an H to it the product is a secondary alcohol.",
            mark: "a secondary alcohol",
            source: "u7-hdr-meet",
            quote: "The hydride adds to a carbon that already holds two carbon groups, which is why the product is a secondary alcohol.",
          },
        ],
        example: { source: "u7-hdr-nabh4-ester", quote: "NaBH₄ is mild enough to reduce the ketone while leaving the ester." },
      },
      {
        node: "u7-mpv",
        ideas: [
          {
            text: "In MPV the hydride comes from propan-2-ol. Its isopropoxide passes the H on its carbon to the ketone carbon, which reduces the ketone.",
            draw: "isopropoxide",
            mark: "from propan-2-ol",
            source: "u7-mpv-meet",
            quote: "In an MPV reduction, propan-2-ol is the hydride source. Its isopropoxide passes the H on its carbon to the ketone carbon, which reduces the ketone.",
          },
          {
            text: "Oppenauer is MPV run backwards, and it goes that way because excess propanone pushes the equilibrium.",
            mark: "excess propanone",
            source: "u7-mpv-oppenauer",
            quote: "Oppenauer is MPV run backwards. The alcohol hands its C-H hydride to propanone and becomes the ketone. It runs this way because the excess of propanone pushes the equilibrium.",
          },
          {
            text: "The aluminum complex delivers its hydride to the carbonyl carbon only, so MPV leaves a C=C untouched.",
            mark: "leaves a C=C untouched",
            source: "u7-mpv-enal",
            quote: "The aluminum complex delivers the hydride to the carbonyl carbon and nowhere else, which is why the C=O becomes CH₂OH while the conjugated C=C comes through intact.",
          },
        ],
        example: { source: "u7-mpv-byproduct", quote: "Propan-2-ol has given up the H on its carbon, so it becomes propanone." },
      },
      {
        node: "u7-cannizzaro",
        ideas: [
          {
            text: "Cannizzaro needs an aldehyde with no alpha H. Without one no enolate can form, so hydroxide adds to the C=O instead.",
            draw: "adduct",
            mark: "no alpha H",
            source: "u7-can-meet",
            quote: "Cannizzaro needs an aldehyde with no alpha H, because without one no enolate can form and hydroxide adds to the C=O instead.",
          },
          {
            text: "In a Cannizzaro one aldehyde goes up in oxidation level and one goes down, so the products always come as a carboxylate and an alcohol.",
            mark: "a carboxylate and an alcohol",
            source: "u7-can-pair",
            quote: "One aldehyde goes up in oxidation level while the other goes down. So the products always come as a pair, one carboxylate with one alcohol.",
          },
          {
            text: "Add methanal and it is the aldehyde oxidized to formate. It is the more reactive of the two, so hydroxide adds to it and it gives its hydride away.",
            draw: "crossed",
            mark: "formate",
            source: "u7-can-crossed",
            quote: "In a crossed Cannizzaro, methanal ends up as formate. It is the more reactive aldehyde, so hydroxide adds to it first.",
          },
        ],
        example: { source: "u7-can-pair", quote: "One aldehyde goes down to the alcohol while the other goes up to the carboxylate." },
      },
      {
        node: "u7-faces",
        ideas: [
          {
            text: "A flat C=O has two faces. Rank the three groups on its carbon, O first: if they turn clockwise toward you, that face is Re; counterclockwise, it is Si.",
            mark: "Re",
            source: "u7-fa-label",
            quote: "Rank the three groups on the C=O carbon: O first, then ethyl, then methyl.",
          },
          {
            text: "With nothing chiral in the flask, hydride hits each face equally often, so both the R and the S alcohol form.",
            mark: "each face equally often",
            source: "u7-fa-why-both",
            quote: "Hydride hits each face equally often, which gives the R and S alcohols in equal amounts.",
          },
          {
            text: "Attack at one named face gives one enantiomer, never both.",
            mark: "one enantiomer",
            source: "u7-fa-product",
            quote: "A named face gives one enantiomer.",
          },
          {
            text: "Re and Si name a face of the flat ketone; R and S name the product. Whether Re gives R depends on where the new group ranks.",
            mark: "where the new group ranks",
            source: "u7-fa-why-not-rs",
            quote: "Re and Si name a face of the flat ketone, while R and S name the product. Whether Re gives R depends on where the new group ranks",
          },
        ],
        example: { source: "u7-fa-both", quote: "Each face gives one mirror image of pentan-2-ol, so both the R and the S alcohol form." },
      },
    ],
    mistakes: [
      {
        mistake: "Writing the alcohol before any workup.",
        fix: "Draw O⁻ until the workup. The H comes from H₃O⁺, a step of its own.",
        source: "u7-mech-alkoxide",
        quote: "Nothing has protonated that oxygen yet, so it is an alkoxide.",
      },
      {
        mistake: "Adding a Grignard to a ketone that also carries an O-H.",
        fix: "The Grignard grabs that proton first, so it never reaches the C=O.",
        source: "u7-grg-proton",
        quote: "The Grignard, a strong base, grabs that proton first",
      },
      {
        mistake: "Using NaBH₄ to reduce an ester.",
        fix: "NaBH₄ is too mild for an ester. Reach for LiAlH₄.",
        source: "u7-hdr-nabh4-ester",
        quote: "NaBH₄ is mild enough to reduce the ketone while leaving the ester.",
      },
      {
        mistake: "Drawing one enantiomer from an achiral ketone and hydride.",
        fix: "Draw both. The flat C=O is hit from either side equally.",
        source: "u7-hdr-racemic",
        quote: "Both enantiomers form, since hydride reaches the flat carbonyl from either face equally.",
      },
      {
        mistake: "Running a Cannizzaro on an aldehyde with an alpha H.",
        fix: "Any H on the carbon next to CHO rules it out, because base would make the enolate instead.",
        source: "u7-can-furfural",
        quote: "A Cannizzaro needs an aldehyde with no alpha H",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Hydrates and acetals",
    optional: false,
    checkpoint: "u7-quiz-b",
    lessons: [
      {
        node: "u7-hydration",
        ideas: [
          {
            text: "Water's OH goes to the carbonyl carbon and its H to the oxygen, which leaves two OH groups on one carbon, a gem-diol.",
            mark: "a gem-diol",
            source: "u7-hyd-meet",
            quote: "When water adds across the C=O, its OH lands on the carbon and its H on the oxygen, which leaves one carbon holding two OH groups, the arrangement called a gem-diol.",
          },
          {
            text: "Electron-withdrawing groups pull density off the carbonyl carbon and make the C=O less stable, which tips the balance toward the hydrate. Alkyl groups push the other way.",
            mark: "toward the hydrate",
            source: "u7-hyd-chloral",
            quote: "The CCl₃ group pulls electron density off the carbonyl carbon, which makes the C=O less stable than its hydrate. Ethanal's methyl and propanone's two alkyl groups push the other way, toward the carbonyl.",
          },
          {
            text: "Hydration runs both ways. The hydrate's two OH groups are equivalent and either can leave, which is how ¹⁸O from water ends up in the C=O.",
            mark: "either can leave",
            source: "u7-hyd-label",
            quote: "The two are equivalent, and either can leave. Hydration is reversible",
          },
        ],
        example: { source: "u7-hyd-meet", quote: "Water adds across the C=O, OH to the carbon, H to the oxygen. That leaves both OH groups on one carbon, which is what a gem-diol is." },
      },
      {
        node: "u7-cyanohydrin",
        ideas: [
          {
            text: "Cyanide bonds to the carbonyl carbon through its own carbon. The alkoxide then takes H from HCN, which leaves OH and CN on the same carbon.",
            draw: "alkoxide",
            mark: "OH and CN",
            source: "u7-cyn-meet",
            quote: "Cyanide's carbon bonds to the carbonyl carbon, and the alkoxide that forms takes an H from HCN.",
          },
          {
            text: "Making a cyanohydrin adds exactly one carbon to the molecule, because cyanide bonds through its C≡N carbon.",
            mark: "exactly one carbon",
            source: "u7-cyn-carbon",
            quote: "Because cyanide bonds through its own carbon, the C≡N carbon joins the molecule",
          },
          {
            text: "Hot aqueous acid hydrolyzes the nitrile to COOH and leaves the OH alone, so a cyanohydrin becomes an alpha-hydroxy acid.",
            draw: "acid",
            mark: "an alpha-hydroxy acid",
            source: "u7-cyn-acid",
            quote: "Hot aqueous acid turns C≡N into COOH while the OH stays, which gives an alpha-hydroxy acid.",
          },
        ],
        example: { source: "u7-cyn-carbon", quote: "Cyanide brings exactly one carbon" },
      },
      {
        node: "u7-acetal",
        ideas: [
          {
            text: "One alcohol adds across the C=O, so the old carbonyl carbon ends up with one OR and one OH. A carbon holding that pair is a hemiacetal.",
            mark: "a hemiacetal",
            source: "u7-acl-meet",
            quote: "One alcohol adds across the C=O, leaving OCH₃ beside OH on the same carbon. That pairing is a hemiacetal.",
          },
          {
            text: "Acid turns the hemiacetal's OH into water, which leaves. Then a second alcohol bonds in its place, pushed along by the excess alcohol and by taking the water out.",
            draw: "cation",
            mark: "a second alcohol bonds in its place",
            source: "u7-acl-acetal",
            quote: "Acid protonates the hemiacetal's OH and it leaves as water. A second methanol bonds where it was. Excess methanol pushes that step forward, and so does taking the water out.",
          },
          {
            text: "Aqueous acid takes an acetal apart by running its formation backwards, so the carbonyl comes back and the alcohols are set free.",
            mark: "running its formation backwards",
            source: "u7-acl-hydrolysis",
            quote: "In aqueous acid the steps that made the acetal run backwards.",
          },
          {
            text: "Both OH groups of a 1,2-diol bond to the same carbonyl carbon, so the acetal is a five-membered ring, a 1,3-dioxolane.",
            draw: "ring",
            mark: "a 1,3-dioxolane",
            source: "u7-acl-diol",
            quote: "Both OH groups end up on the same carbon, giving a cyclic acetal with a five-membered 1,3-dioxolane ring.",
          },
        ],
        example: { source: "u7-acl-acetal", quote: "Acid protonates the hemiacetal's OH, which leaves as water." },
      },
      {
        node: "u7-thioacetal",
        ideas: [
          {
            text: "A dithiol makes a thioacetal exactly as a diol makes an acetal. An SH adds to C=O the way an OH does.",
            mark: "exactly as a diol makes an acetal",
            source: "u7-thi-meet",
            quote: "Dithiols make thioacetals exactly as diols make acetals",
          },
          {
            text: "Raney Ni swaps every C-S bond for C-H. On a dithiane made from an aldehyde, the old CHO carbon already has one H, so it ends as CH₃.",
            mark: "ends as CH₃",
            source: "u7-thi-raney",
            quote: "Raney Ni replaces both C-S bonds with C-H. The old aldehyde carbon already had one H, and with two more it becomes CH₃.",
          },
          {
            text: "A thioacetal followed by Raney Ni takes C=O to CH₂ under neutral conditions. Both routes leave CH₂ where the C=O was, which is why it gives the same product a Clemmensen would.",
            mark: "the same product a Clemmensen would",
            source: "u7-thi-same",
            quote: "Thioacetal plus Raney Ni is the neutral way to take C=O to CH₂. A Clemmensen on the same ketone gives the same product, since both routes leave CH₂ where the C=O was.",
          },
        ],
        example: { source: "u7-thi-meet", quote: "Dithiols make thioacetals exactly as diols make acetals" },
      },
      {
        node: "u7-protect",
        ideas: [
          {
            text: "Protecting a ketone turns its C=O into an acetal ring. No C=O is left, so a nucleophile or a base has nothing to attack.",
            mark: "an acetal ring",
            source: "u7-pro-meet",
            quote: "That is the point of protecting it, because with the C=O gone a nucleophile or a base has nothing to attack.",
          },
          {
            text: "The protecting group comes off in aqueous acid, which runs acetal formation in reverse and hands back the ketone.",
            mark: "aqueous acid",
            source: "u7-pro-off",
            quote: "Aqueous acid runs acetal formation in reverse",
          },
          {
            text: "An acetal oxygen has to be protonated before it can leave. Base has no proton to give, so the acetal survives base and comes off only in aqueous acid.",
            mark: "only in aqueous acid",
            source: "u7-pro-base",
            quote: "Acetals survive base and come off only in aqueous acid. An acetal oxygen has to be protonated before it can leave. Base has no proton to give it",
          },
          {
            text: "Given one equivalent of diol, the aldehyde takes it before the ketone does. Its carbonyl carbon has fewer alkyl groups feeding it electrons and crowding it, so it reacts faster.",
            mark: "the aldehyde takes it before the ketone does",
            source: "u7-pro-which",
            quote: "Fewer alkyl groups make the aldehyde the more reactive C=O, so it gets protected first.",
          },
          {
            text: "To reduce an ester and keep a ketone, protect the ketone as an acetal first. The acetal has no C=O, so LiAlH₄ passes it by, and acid takes it off afterwards.",
            draw: "ester",
            mark: "protect the ketone as an acetal",
            source: "u7-pro-ester",
            quote: "The ketone comes through untouched because it sat as an acetal while LiAlH₄ reduced the ester",
          },
        ],
        example: { source: "u7-pro-meet", quote: "No C=O is left for a nucleophile." },
      },
    ],
    mistakes: [
      {
        mistake: "Stopping at the hemiacetal with excess alcohol and the water removed.",
        fix: "That is only halfway. While water is being taken out, the reaction goes on to two OR.",
        source: "u7-acl-acetal",
        quote: "Acid protonates the hemiacetal's OH, which leaves as water. A second methanol takes its place",
      },
      {
        mistake: "Drawing the acetal when only one alcohol has added.",
        fix: "One alcohol gives the hemiacetal, an OR and an OH on one carbon. The acetal needs a second alcohol and the loss of water.",
        source: "u7-acl-meet",
        quote: "A carbon with an OR and an OH is a hemiacetal; the acetal needs a second methanol and the loss of water.",
      },
      {
        mistake: "Taking an acetal off with aqueous base.",
        fix: "Base leaves it alone. Reach for H₃O⁺.",
        source: "u7-pro-base",
        quote: "Acetals survive base and come off only in aqueous acid.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Imines, enamines and CH₂",
    optional: false,
    checkpoint: "u7-quiz-c",
    lessons: [
      {
        node: "u7-imine",
        ideas: [
          {
            text: "A primary amine adds to the ketone, then the carbinolamine loses water, which leaves a C=N, an imine.",
            draw: "carbinolamine",
            mark: "an imine",
            source: "u7-imn-meet",
            quote: "First the amine adds. The carbinolamine then loses water, leaving N double bonded to the old carbonyl carbon. That C=N is an imine.",
          },
          {
            text: "Making a C=N uses two N-H, one in the carbinolamine step and one as the C=N forms. Only a primary amine has two to give, so only a primary amine makes an imine.",
            mark: "a primary amine",
            source: "u7-imn-which",
            quote: "Imine formation spends two N-H bonds, one in the carbinolamine step and one when the C=N forms. Propan-1-amine is the only primary amine here, which makes it the only one with two to spend.",
          },
          {
            text: "To hydrolyze an imine, split the C=N. Water's oxygen goes to the carbon, which becomes the carbonyl, and the nitrogen half leaves as the amine.",
            mark: "the nitrogen half leaves as the amine",
            source: "u7-imn-hydrolysis",
            quote: "Hydrolysis splits the C=N at the double bond. The carbon half takes water's oxygen and becomes the carbonyl",
          },
        ],
        example: { source: "u7-imn-meet", quote: "The nitrogen ends up double bonded to the old carbonyl carbon, which is an imine." },
      },
      {
        node: "u7-derivative-tests",
        ideas: [
          {
            text: "Each reagent condenses through an NH₂, so every derivative has a C=N. What hangs on that N gives it its name.",
            mark: "a C=N",
            source: "u7-der-match",
            quote: "Every derivative is a C=N, because each reagent condenses through an NH₂, and the group left on N gives it its name.",
          },
          {
            text: "NH₂OH behaves like a primary amine, so it condenses with the C=O by the imine route. Water leaves, and the C=N-OH that forms is an oxime.",
            mark: "an oxime",
            source: "u7-der-meet",
            quote: "NH₂OH acts like a primary amine, so its N ends double bonded to the carbonyl carbon as water leaves. C=N-OH is an oxime.",
          },
          {
            text: "An ester's OR group stabilizes its C=O, so it does not react under test conditions, and an alcohol has no C=O at all. That leaves aldehydes and ketones as what 2,4-DNP picks out.",
            draw: "dnp",
            mark: "aldehydes and ketones",
            source: "u7-der-which",
            quote: "The OR group stabilizes an ester's C=O, so ethyl acetate gives no hydrazone. Butan-2-ol has no C=O at all.",
          },
        ],
        example: { source: "u7-der-meet", quote: "C=N-OH is an oxime." },
      },
      {
        node: "u7-ald-to-acid",
        ideas: [
          {
            text: "An aldehyde still has a C-H on its carbonyl carbon, and that C-H is easy to turn into C-OH. That is why aldehydes oxidize so readily to carboxylic acids.",
            mark: "carboxylic acids",
            source: "u7-ox-meet",
            quote: "Aldehydes oxidize easily to carboxylic acids because the carbonyl carbon still carries a C-H",
          },
          {
            text: "Tollens reagent only oxidizes an aldehyde's C-H. A ketone has no such H and an alcohol is beyond so mild a reagent, which makes Tollens a test for aldehydes.",
            mark: "a test for aldehydes",
            source: "u7-ox-tollens",
            quote: "It can turn an aldehyde's C-H into C-OH, but it cannot touch a ketone, which has no H on its carbonyl carbon, or an alcohol, which needs a stronger oxidant.",
          },
        ],
        example: { source: "u7-ox-meet", quote: "The aldehyde C-H becomes C-OH. That is one more bond to oxygen, which makes a carboxylic acid." },
      },
      {
        node: "u7-enamine",
        ideas: [
          {
            text: "With a secondary amine the iminium has no N-H to lose, so an alpha C-H goes instead and the product is an enamine, N-C=C.",
            draw: "iminium",
            mark: "an enamine, N-C=C",
            source: "u7-enm-meet",
            quote: "Pyrrolidine is a secondary amine, so the iminium it forms has no N-H left to lose. A proton comes off an alpha carbon instead",
          },
          {
            text: "Which proton goes last decides the product. An N-H gives an imine, and an alpha C-H gives an enamine.",
            mark: "an enamine",
            source: "u7-enm-site",
            quote: "The last proton lost decides the product. Take N-H and you get an imine. This N⁺ has no H, which is why the alpha C-H goes and an enamine forms.",
          },
          {
            text: "Aqueous acid runs enamine formation backwards through the iminium, which turns the enamine back into the ketone and the secondary amine.",
            mark: "through the iminium",
            source: "u7-enm-hydrolysis",
            quote: "Aqueous acid runs enamine formation backwards. Protonating the alpha carbon rebuilds the iminium",
          },
        ],
        example: { source: "u7-enm-meet", quote: "After the amine adds, water leaves, giving an iminium with no N-H." },
      },
      {
        node: "u7-to-ch2",
        ideas: [
          {
            text: "In a Clemmensen, Zn(Hg) in hot HCl strips the oxygen off a C=O. The carbonyl carbon then ends as CH₂.",
            mark: "ends as CH₂",
            source: "u7-ch2-meet",
            quote: "Zn(Hg) in hot HCl strips the oxygen off the carbonyl carbon and puts C-H bonds where both C-O bonds were",
          },
          {
            text: "Wolff-Kishner does the same job in hot base, in two steps, since the hydrazone has to form before the base can pull off N₂.",
            draw: "hydrazone",
            mark: "in hot base",
            source: "u7-ch2-wk",
            quote: "Wolff-Kishner takes C=O to CH₂ in hot base in two steps, since the hydrazone has to form before the base can pull off N₂ and leave the CH₂.",
          },
          {
            text: "If the molecule also carries an acetal, choose Wolff-Kishner, because the acetal survives base but opens in hot aqueous acid.",
            mark: "choose Wolff-Kishner",
            source: "u7-ch2-acetal",
            quote: "The acetal survives base but opens in hot aqueous acid.",
          },
        ],
        example: { source: "u7-ch2-meet", quote: "Clemmensen removes the carbonyl oxygen completely, which turns C=O into CH₂." },
      },
    ],
    mistakes: [
      {
        mistake: "Making an imine from a secondary amine.",
        fix: "Count its N-H. There is only one, so draw the enamine.",
        source: "u7-imn-which",
        quote: "A primary amine has two H on N.",
      },
      {
        mistake: "Forgetting the water an imine gives off.",
        fix: "The carbonyl oxygen leaves as water, since it takes one H from the nitrogen and one from the acid catalyst.",
        source: "u7-imn-water",
        quote: "The carbonyl oxygen is what leaves, taking two H with it, one from the nitrogen and one lent by the acid catalyst",
      },
      {
        mistake: "Putting the enamine C=C on an alpha carbon with no H.",
        fix: "Only an alpha carbon with an H can host the C=C, since that H is the one lost to make it.",
        source: "u7-enm-count",
        quote: "Each alpha carbon with an H can host the enamine C=C.",
      },
      {
        mistake: "Expecting a ketone to pass the Tollens test.",
        fix: "Look for a C-H on the C=O carbon. A ketone has none, so no silver forms.",
        source: "u7-ox-ketone",
        quote: "There is no C-H to turn into C-OH.",
      },
      {
        mistake: "Using hot acid on a molecule that carries an acetal.",
        fix: "The acid would open it. Take the C=O to CH₂ in base instead, with Wolff-Kishner.",
        source: "u7-ch2-acetal",
        quote: "The acetal survives base",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Wittig, enones and routes",
    optional: false,
    checkpoint: "u7-quiz-d",
    lessons: [
      {
        node: "u7-wittig",
        ideas: [
          {
            text: "In a Wittig the ylide carbon takes the oxygen's place. =O becomes =CHR at the very same carbon.",
            draw: "forms",
            mark: "at the very same carbon",
            source: "u7-wit-meet",
            quote: "The ylide carbon takes the place of the carbonyl oxygen, so C=O becomes C=CH₂, exactly where the C=O was.",
          },
          {
            text: "Every Wittig makes Ph₃P=O, since the carbonyl oxygen has to end on phosphorus, and that very strong P=O bond drives the reaction.",
            draw: "oxide",
            mark: "Ph₃P=O",
            source: "u7-wit-byproduct",
            quote: "In every Wittig the carbonyl oxygen ends on phosphorus as triphenylphosphine oxide, because forming that very strong P=O bond is what drives the reaction.",
          },
          {
            text: "To plan a Wittig, cut the C=C in two. Either half can be the carbonyl and the other the ylide, so it works either way round.",
            mark: "Either half can be the carbonyl",
            source: "u7-wit-retro",
            quote: "Cut the target's C=C in two. One side was the carbonyl and the other the ylide, and either side can play either role.",
          },
        ],
        example: { source: "u7-wit-meet", quote: "C=O becomes C=CH₂, exactly where the C=O was." },
      },
      {
        node: "u7-hwe",
        ideas: [
          {
            text: "The phosphonate carbanion adds to the C=O and the phosphate leaves, which forms the C=C. With an ester on the carbanion, the E alkene is the main product.",
            mark: "the E alkene",
            source: "u7-hwe-meet",
            quote: "The phosphonate carbanion adds to the C=O, then the phosphate leaves and takes the oxygen with it, which forms the C=C. With an ester stabilizing the carbanion, the E alkene is the main product.",
          },
          {
            text: "The HWE leaves its oxygen on phosphorus as a phosphate salt. That salt washes out in water, so it is easier to get rid of than Ph₃P=O.",
            draw: "phosphate",
            mark: "a phosphate salt",
            source: "u7-hwe-byproduct",
            quote: "The carbonyl oxygen ends on phosphorus as a phosphate salt. It washes out in water, which makes it easier to remove than Ph₃P=O.",
          },
          {
            text: "The carbanion carbon attacks the C=O, so those two carbons are the ones joined by the new C=C.",
            mark: "those two carbons",
            source: "u7-hwe-where",
            quote: "The carbanion carbon attacks the C=O, which is why those same two atoms become the C=C.",
          },
        ],
        example: { source: "u7-hwe-meet", quote: "With an ester on the carbanion the E alkene dominates." },
      },
      {
        node: "u7-12v14",
        ideas: [
          {
            text: "Grignards and organolithiums are hard nucleophiles. They go straight for the carbonyl carbon and add 1,2 to an enone.",
            mark: "add 1,2",
            source: "u7-cj-meet",
            quote: "hard nucleophiles such as Grignards and organolithiums go straight for the carbonyl carbon. That means a 1,2-addition",
          },
          {
            text: "A cuprate is soft, so it adds 1,4, at the far end of the C=C, and leaves the carbonyl carbon alone.",
            mark: "adds 1,4",
            source: "u7-cj-cuprate",
            quote: "A cuprate is soft, and soft nucleophiles add 1,4, here to C3 at the far end of the C=C. The carbonyl carbon is never touched",
          },
          {
            text: "In C=C-C=O the carbonyl's positive charge spreads out to the beta carbon, which is where conjugate addition happens.",
            draw: "beta",
            mark: "the beta carbon",
            source: "u7-cj-site",
            quote: "Soft cuprates go to the beta carbon because C=C-C=O spreads the carbonyl's positive charge out to it",
          },
          {
            text: "The enol from a 1,4-addition moves its O-H proton to the alpha carbon and becomes the more stable ketone, so the product is drawn as the ketone.",
            draw: "enol",
            mark: "the more stable ketone",
            source: "u7-cj-keto",
            quote: "An enol moves its O-H proton to the alpha carbon and becomes the ketone, which is far more stable.",
          },
        ],
        example: { source: "u7-cj-cuprate", quote: "A cuprate is soft, so it adds to the far alkene carbon (C3)." },
      },
      {
        node: "u7-bv",
        ideas: [
          {
            text: "In a Baeyer-Villiger the new O goes next to whichever group migrates better. The order runs H, 3°, 2° and aryl, 1°, then methyl.",
            mark: "whichever group migrates better",
            source: "u7-bv-tbu",
            quote: "In a Baeyer-Villiger the new O goes next to whichever group migrates better, and the order runs H, 3°, 2° and aryl, 1°, then methyl.",
          },
          {
            text: "mCPBA slips an O into the ring next to the carbonyl carbon, so a cyclic ketone becomes a lactone one atom bigger.",
            draw: "ring",
            mark: "a lactone one atom bigger",
            source: "u7-bv-meet",
            quote: "An O slips in beside the carbonyl carbon, so the six-membered ring grows to a seven-membered lactone.",
          },
          {
            text: "If both groups on the C=O are the same, it makes no difference which one migrates, since the ester comes out the same either way.",
            mark: "the ester comes out the same",
            source: "u7-bv-sym",
            quote: "Both groups are ethyl, so whichever moves gives the same ester",
          },
        ],
        example: { source: "u7-bv-ph", quote: "Phenyl migrates in preference to methyl, so the O ends between the C=O and the ring." },
      },
      {
        node: "u7-synthesis",
        ideas: [
          {
            text: "Count the carbons in the start and the target first. The difference is the piece you added, and it names the reagent.",
            mark: "Count the carbons",
            source: "u7-sy-meet",
            quote: "Count the carbons first: propanal has three and pentan-3-ol has five, so a two-carbon piece was added.",
          },
          {
            text: "To find the start, work backwards: take off the group the Grignard added and turn that carbon back into C=O.",
            mark: "work backwards",
            source: "u7-sy-start",
            quote: "Work backwards: remove the group the Grignard added from the OH carbon and turn that carbon back into C=O.",
          },
          {
            text: "Start from the biggest piece you can. A starting material that already holds most of the product's carbons leaves less to build.",
            mark: "most of the product's carbons",
            source: "u7-sy-carbons",
            quote: "On the course's synthesis page the starting material must supply most of the product's carbons.",
          },
          {
            text: "Each step needs what the step before made, so order the steps by what each reagent acts on. Workup is a step of its own.",
            mark: "what the step before made",
            source: "u7-sy-order",
            quote: "Each step needs what the step before made.",
          },
        ],
        example: { source: "u7-sy-order", quote: "workup turns the alkoxide into hexan-3-ol, and only then is there an alcohol for PCC to oxidize to hexan-3-one." },
      },
    ],
    mistakes: [
      {
        mistake: "Putting the Wittig C=C one carbon off.",
        fix: "The new C=C sits exactly where the C=O was, because the ylide carbon replaces the oxygen.",
        source: "u7-wit-meet",
        quote: "C=O becomes C=CH₂, exactly where the C=O was.",
      },
      {
        mistake: "Adding a Grignard 1,4 to an enone.",
        fix: "Put its carbon on the C=O. A cuprate is the one that adds 1,4.",
        source: "u7-cj-meet",
        quote: "A Grignard is a hard nucleophile, so it goes straight to the carbonyl carbon",
      },
      {
        mistake: "Drawing a 1,4 product as its enol.",
        fix: "Draw the ketone. The enol turns into it because the ketone is more stable.",
        source: "u7-cj-keto",
        quote: "An enol moves its O-H proton to the alpha carbon and becomes the ketone, which is far more stable.",
      },
      {
        mistake: "Moving the methyl in a Baeyer-Villiger of a methyl ketone.",
        fix: "Let the phenyl move. The O goes between it and the C=O.",
        source: "u7-bv-ph",
        quote: "Phenyl migrates in preference to methyl",
      },
    ],
  },
];

export const U7_GUIDE: UnitGuide = {
  unitId: "u7",
  intro:
    "This unit is about what a nucleophile does to an aldehyde or ketone C=O. Acetals, imines, enamines, Grignards, hydrides and the Wittig all start with that one attack.",
  // 5 Dec 2026 (orgo2-dec04, piece units-6-7): the aldehyde and ketone reaction wheel (cards/wheel) sums up this unit.
  also: { href: hrefForWheel("aldehydes-ketones"), label: "See every reaction on the aldehyde and ketone wheel" },
  stages: STAGES,
  examples: U7_GUIDE_EXAMPLES,
  placeholder: true,
};
