/**
 * Unit 8's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 8 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU8.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases.
 *
 * u8-ladder quotes its own pool, wired on 23 Oct ahead of the acyl sort.
 * Side quests sit in the stage of the lesson they branch from. The drawings
 * are generated: u8Guide.figures.ts, by scripts/guide_u8.py. This file is
 * loaded only when a student opens the Unit 8 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U8_GUIDE_EXAMPLES } from "./u8Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Acidity and reactivity",
    optional: false,
    checkpoint: "u8-quiz-a",
    lessons: [
      {
        node: "u8-acidity",
        ideas: [
          {
            text: "Judge an acid by the base it leaves behind. A carboxylate shares its charge over two oxygens, so the CO₂H proton is the one that goes.",
            mark: "the base it leaves behind",
            source: "u8-acd-meet",
            quote: "Judge an acid by the base it leaves behind.",
          },
          {
            text: "Acetate spreads its charge over two oxygens by resonance and ethoxide keeps it on one, which is why acetic acid is far more acidic than ethanol.",
            source: "u8-acd-why-res",
            quote: "Acetate spreads its charge over two oxygens by resonance, while ethoxide keeps it on one, so acetate is the more stable base.",
          },
          {
            text: "An acid-base equilibrium lies on the side of the weaker acid, so NaHCO₃ pulls a carboxylic acid into water and leaves a phenol behind.",
            mark: "the side of the weaker acid",
            source: "u8-acd-why-bicarb",
            quote: "The equilibrium lies on the side of the weaker acid.",
          },
          {
            text: "A Grignard cannot be made on a molecule with an acidic proton, because the proton moves to the carbon as soon as the reagent forms.",
            source: "u8-acd-grignard",
            quote: "A Grignard reagent cannot be made on a molecule that holds an acidic proton.",
          },
        ],
        example: { source: "u8-acd-bicarb", quote: "so bicarbonate takes its proton. The charged salt dissolves in water." },
      },
      {
        node: "u8-tetrahedral",
        ideas: [
          {
            text: "Add, then eliminate. The leaving group goes while the nucleophile stays, so the C=O is back at the end.",
            mark: "Add, then eliminate",
            source: "u8-tet-net",
            quote: "Add, then eliminate. The leaving group goes while the nucleophile stays, with the carbonyl back at the end.",
          },
          {
            text: "The intermediate keeps every group the carbon had, plus the nucleophile, with O⁻ in place of C=O, because nothing has left yet.",
            source: "u8-tet-int",
            quote: "The intermediate keeps every group the carbon had, plus the nucleophile, with O⁻ in place of C=O. Nothing has left yet, which is why Cl is still attached.",
          },
          {
            text: "The group that leaves is the one that takes the molecule down the ladder, which is why chloride goes and methoxide stays.",
            mark: "down the ladder",
            source: "u8-tet-leave",
            quote: "The group that leaves is the one that takes the molecule down the ladder.",
          },
          {
            text: "The net change is a substitution, because the C=O survives and the group on it changes.",
            source: "u8-tet-net",
            quote: "The net change is a substitution, because the C=O survives and the group on it changes.",
          },
        ],
        example: { source: "u8-tet-product", quote: "As the C=O reforms it pushes out chloride." },
      },
      {
        node: "u8-ladder",
        ideas: [
          {
            text: "The better the leaving group, the higher the rung, which puts anhydride above ester and ester above amide.",
            mark: "the higher the rung",
            source: "u8-lad-top",
            quote: "Anhydride sits above ester and ester above amide, because the better the leaving group, the higher the rung.",
          },
          {
            text: "Name the group on the C=O carbon first. Cl means acyl chloride, the top rung, since chloride is the best leaving group on the ladder.",
            source: "u8-lad-meet",
            quote: "Start by naming the group on the C=O carbon. When that group is Cl the compound is an acyl chloride, the top rung.",
          },
          {
            text: "Downhill is free from an acyl chloride, anhydride or ester, but a free acid needs activation even to go down, because an amine takes its proton first.",
            source: "u8-lad-down",
            quote: "Downhill is free from an acyl chloride, anhydride or ester. A free acid is the exception, because an amine or base takes its proton first. The acid needs activation (SOCl₂ or DCC) even to go down.",
          },
          {
            text: "Amides sit lowest of the neutral derivatives, since nitrogen is the worst leaving group among them.",
            source: "u8-lad-bottom",
            quote: "Amides sit lowest of the neutral derivatives. Nitrogen is the worst leaving group among them, which is why they react last.",
          },
        ],
        example: { source: "u8-lad-down", quote: "Acyl chloride to ester is a step down the ladder, so ethanol alone does it." },
      },
      {
        node: "u8-naming",
        ideas: [
          {
            text: "An ester's name is two words. The first is the alkyl group on the O, and the second is the acid part ending in -oate.",
            mark: "the alkyl group on the O",
            source: "u8-nm-ester",
            quote: "An ester's name is two words. The first is the alkyl group on the O.",
          },
          {
            text: "A group on an amide's nitrogen takes the locant N, not a number, so it never joins the chain.",
            source: "u8-nm-amide",
            quote: "A group on the nitrogen takes the locant N, not a number",
          },
          {
            text: "An acid's C=O carbon is C1, so count the chain from there.",
            source: "u8-nm-acid",
            quote: "An acid ends in -oic acid, and its C=O carbon is C1.",
          },
        ],
        example: { source: "u8-nm-why-first", quote: "The alkyl group on the O always comes first, as its own word ending in -yl." },
      },
    ],
    mistakes: [
      {
        mistake: "Judging acidity by how weak the O-H bond looks.",
        fix: "Compare the bases left behind. A carboxylate spreads its charge over two O, and an alkoxide keeps it on one.",
        source: "u8-acd-why-res",
        quote: "Compare the bases, not the acids.",
      },
      {
        mistake: "Letting the nucleophile leave again from the tetrahedral intermediate.",
        fix: "The group that leaves is the one that takes the molecule down the ladder, so the nucleophile stays.",
        source: "u8-tet-leave",
        quote: "The group that leaves is the one that takes the molecule down the ladder.",
      },
      {
        mistake: "Treating acyl substitution as an addition.",
        fix: "The C=O comes back, so the net change is a swap of the group on it.",
        source: "u8-tet-net",
        quote: "The net change is a substitution, because the C=O survives and the group on it changes.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Acyl chlorides and anhydrides",
    optional: false,
    checkpoint: "u8-quiz-b",
    lessons: [
      {
        node: "u8-to-acylcl",
        ideas: [
          {
            text: "SOCl₂ turns RCOOH into RCOCl, which swaps the poor leaving group OH for Cl.",
            mark: "RCOOH into RCOCl",
            source: "u8-acl-meet",
            quote: "SOCl₂ turns RCOOH into RCOCl. It trades OH, a poor leaving group, for Cl, which lifts the acid to the top rung of the ladder.",
          },
          {
            text: "SOCl₂ ends up as SO₂ plus HCl. Both escape as gases, which drives the reaction forward.",
            source: "u8-acl-byproducts",
            quote: "SOCl₂ ends up as SO₂ plus HCl. Both are gases that escape the flask, which drives the reaction forward.",
          },
          {
            text: "Uphill moves need activation, since OH has to become a better leaving group first. Downhill is free except from a free acid.",
            mark: "Downhill is free except from a free acid",
            source: "u8-acl-uphill",
            quote: "Uphill moves on the ladder need activation, because OH has to become a better leaving group first.",
          },
          {
            text: "Climb once with SOCl₂, then walk down to whatever derivative you need, since every step down from the acyl chloride runs on its own.",
            source: "u8-acl-next",
            quote: "Climb once with SOCl₂, then walk down to whatever derivative you need.",
          },
        ],
        example: { source: "u8-acl-meet", quote: "Cl takes the place of the OH on the C=O carbon. The C=O stays." },
      },
      {
        node: "u8-hvz",
        ideas: [
          {
            text: "HVZ puts one Br on the alpha carbon of an acid, because it runs through the enol of the acyl bromide.",
            mark: "the alpha carbon",
            source: "u8-hvz-meet",
            quote: "HVZ puts one Br on the alpha carbon of an acid.",
          },
          {
            text: "Without an alpha H there is no HVZ, since the Br has to replace an H on that carbon.",
            source: "u8-hvz-none",
            quote: "Without an alpha H there is no HVZ, since the Br has to replace an H on that carbon and here there is none.",
          },
          {
            text: "The alpha bromide is a handle for SN2. NH₃ displaces it, which turns the acid into an amino acid.",
            mark: "an amino acid",
            source: "u8-hvz-amino",
            quote: "The alpha bromide is a handle for SN2, and here that SN2 makes an amino acid.",
          },
        ],
        example: { source: "u8-hvz-meet", quote: "Br replaces one H on the alpha carbon, next to the C=O." },
      },
      {
        node: "u8-acylcl-all",
        ideas: [
          {
            text: "Acyl chlorides sit on the top rung, so they make every lower derivative. The partner decides which one, whether acid, ester, amide or anhydride.",
            mark: "acid, ester, amide or anhydride",
            source: "u8-all-match",
            quote: "Acyl chlorides sit on the top rung, so they make every lower derivative. The partner decides which one, whether acid, ester, amide or anhydride.",
          },
          {
            text: "Amines are bases, so a second equivalent (or pyridine) mops up the HCl.",
            source: "u8-all-two",
            quote: "Amines are bases, so a second equivalent (or pyridine) mops up the HCl.",
          },
          {
            text: "A secondary amine gives an N,N-disubstituted amide, since the N keeps both of its carbon groups when it bonds to the acyl carbon.",
            source: "u8-all-dimethyl",
            quote: "A secondary amine gives an N,N-disubstituted amide, since the N keeps both of its carbon groups when it bonds to the acyl carbon.",
          },
        ],
        example: { source: "u8-all-match", quote: "Acyl chlorides sit on the top rung, so they make every lower derivative. The partner decides which one, whether acid, ester, amide or anhydride." },
      },
      {
        node: "u8-steglich",
        ideas: [
          {
            text: "Steglich esterification joins an acid to an alcohol with DCC and DMAP. DCC activates the acid, so the reaction does without strong acid.",
            mark: "DCC and DMAP",
            source: "u8-ste-meet",
            quote: "Steglich esterification joins an acid to an alcohol using DCC with DMAP. DCC activates the acid, so the ester forms without strong acid.",
          },
          {
            text: "Steglich conditions are mild, which is why they suit acid-sensitive or bulky alcohols. Even a tertiary alcohol forms its ester.",
            source: "u8-ste-tbu",
            quote: "Steglich conditions are mild, which is why they suit acid-sensitive or bulky alcohols. Even a tertiary alcohol forms its ester.",
          },
          {
            text: "DCC drives the ester to form because it takes up the water that joining an acid to an alcohol gives off.",
            mark: "takes up the water",
            source: "u8-ste-water",
            quote: "Joining the acid to the alcohol gives off that water, and taking it up is how DCC drives the ester to form.",
          },
          {
            text: "With an amine instead of an alcohol, DCC makes an amide, since it only activates the acid and the amine's N catches it.",
            source: "u8-ste-amide",
            quote: "With an amine instead of an alcohol, DCC makes an amide.",
          },
        ],
        example: { source: "u8-ste-tbu", quote: "Steglich is mild, so even a bulky tertiary alcohol forms its ester." },
      },
      {
        node: "u8-to-anhydride",
        ideas: [
          {
            text: "A 1,4-diacid closes to a five-membered cyclic anhydride on heating, since one acid's OH can reach the other acid's carbon.",
            mark: "a five-membered cyclic anhydride",
            source: "u8-anm-succinic",
            quote: "A 1,4-diacid closes to a five-membered cyclic anhydride on heating.",
          },
          {
            text: "A carboxylate plus an acyl chloride gives an anhydride, which puts two acyl groups on one O.",
            source: "u8-anm-meet",
            quote: "A carboxylate plus an acyl chloride gives an anhydride.",
          },
          {
            text: "Anhydride means 'without water', which fits, since the ring closes by losing one H₂O.",
            mark: "losing one H₂O",
            source: "u8-anm-water",
            quote: "Anhydride means 'without water', and the name fits, since the ring closes by losing one H₂O.",
          },
        ],
        example: { source: "u8-anm-succinic", quote: "A 1,4-diacid closes to a five-membered cyclic anhydride on heating." },
      },
      {
        node: "u8-anhydride",
        ideas: [
          {
            text: "Anhydrides acylate alcohols the way acyl chlorides do, a little slower, since they sit one rung lower.",
            mark: "a little slower",
            source: "u8-anh-meet",
            quote: "Anhydrides acylate alcohols the way acyl chlorides do, only a little slower, since they sit one rung lower.",
          },
          {
            text: "One acyl group goes to waste as the carboxylic acid, because it is the leaving group.",
            source: "u8-anh-waste",
            quote: "One acyl group goes to waste as the carboxylic acid.",
          },
          {
            text: "Acyl chloride acylates fastest, then anhydride, then ester, because chloride leaves best, a carboxylate next and an ester's alkoxide worst.",
            source: "u8-anh-vs",
            quote: "Chloride leaves best, a carboxylate next and ethoxide worst, so acetyl chloride is fastest, then the anhydride, then the ester.",
          },
          {
            text: "A cyclic anhydride opens to one molecule that is an ester at one end and an acid at the other, because the leaving carboxylate stays tied to the same chain.",
            mark: "an ester at one end and an acid at the other",
            source: "u8-anh-cyclic",
            quote: "A cyclic anhydride opens to one molecule that is an ester at one end and an acid at the other, because the leaving carboxylate stays tied to the same chain.",
          },
        ],
        example: { source: "u8-anh-waste", quote: "One acyl group goes to waste as the carboxylic acid." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting an acid to climb to an acyl chloride on its own.",
        fix: "Uphill needs an activating reagent such as SOCl₂, because OH has to become a better leaving group first.",
        source: "u8-acl-uphill",
        quote: "Uphill moves on the ladder need activation, because OH has to become a better leaving group first.",
      },
      {
        mistake: "Brominating a carbon past the alpha carbon in HVZ.",
        fix: "HVZ brominates the alpha carbon only, since the enol of the acyl bromide reacts there.",
        source: "u8-hvz-where",
        quote: "HVZ brominates the alpha carbon only, because it works through the enol of the acyl bromide and that enol reacts at the alpha carbon.",
      },
      {
        mistake: "Using one NH₃ per acyl chloride.",
        fix: "HCl forms, so a second equivalent, acting as a base, mops it up.",
        source: "u8-all-two",
        quote: "Amines are bases, so a second equivalent (or pyridine) mops up the HCl.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Esters by equilibrium",
    optional: false,
    checkpoint: "u8-quiz-c",
    lessons: [
      {
        node: "u8-fischer",
        ideas: [
          {
            text: "In a Fischer esterification an acid and an alcohol, with an acid catalyst, give an ester and water. The water carries off the acid's OH, so the alcohol's O ends up in the ester.",
            mark: "an ester and water",
            source: "u8-fis-meet",
            quote: "In a Fischer esterification an acid and an alcohol, with an acid catalyst, give an ester and water.",
          },
          {
            text: "Fischer is an equilibrium. Take a product away and it shifts to make more, so removing water, or using excess alcohol, drives it toward the ester.",
            mark: "removing water, or using excess alcohol",
            source: "u8-fis-drive",
            quote: "Take a product away and it shifts to make more, so removing water as it forms, or using excess alcohol, pulls it toward the ester.",
          },
          {
            text: "Split an ester at the single-bond C-O, because that is the bond the reaction made. The acyl half was the acid and the alkyl half was the alcohol.",
            mark: "The acyl half was the acid and the alkyl half was the alcohol",
            source: "u8-fis-retro",
            quote: "Split an ester at the single bond between the acyl carbon and O, because that is the bond the reaction made. The acyl half was the acid and the O-alkyl half was the alcohol.",
          },
          {
            text: "An intramolecular Fischer esterification gives a lactone, since the molecule's own OH attacks its acyl carbon and the ester closes as a ring.",
            source: "u8-fis-lactone",
            quote: "An intramolecular Fischer esterification gives a lactone, since the molecule's own OH attacks its acyl carbon and the ester closes as a ring.",
          },
        ],
        example: { source: "u8-fis-meet", quote: "In a Fischer esterification an acid and an alcohol, with an acid catalyst, give an ester and water." },
      },
      {
        node: "u8-carboxylate-alk",
        ideas: [
          {
            text: "Carboxylate plus a methyl or primary halide gives an ester, since the carboxylate O attacks in an SN2.",
            mark: "a methyl or primary halide",
            source: "u8-cxa-meet",
            quote: "Carboxylate plus a methyl or primary halide gives an ester.",
          },
          {
            text: "Carboxylate alkylation is O-alkylation, because the negative charge sits on the oxygens.",
            source: "u8-cxa-which",
            quote: "Carboxylate alkylation is O-alkylation.",
          },
          {
            text: "Intramolecular O-alkylation makes a lactone, since the O and the CH₂Br sit on the same chain.",
            source: "u8-cxa-ring",
            quote: "Intramolecular O-alkylation makes a lactone.",
          },
        ],
        example: { source: "u8-cxa-meet", quote: "The carboxylate O attacks CH₃ in an SN2, pushing iodide out." },
      },
      {
        node: "u8-diazomethane",
        ideas: [
          {
            text: "Diazomethane turns an acid into its methyl ester, because the carboxylate takes the CH₃ once the acid has protonated CH₂N₂.",
            mark: "its methyl ester",
            source: "u8-dzm-meet",
            quote: "Diazomethane turns an acid into its methyl ester.",
          },
          {
            text: "The only byproduct is N₂ gas, since both nitrogens of CH₂N₂ leave together and everything else ends up in the ester.",
            source: "u8-dzm-gas",
            quote: "The only byproduct is N₂ gas, since both nitrogens of CH₂N₂ leave together and everything else ends up in the ester.",
          },
          {
            text: "Diazomethane picks the acid out of a molecule, because only an O-H that acidic can protonate it. An alcohol O-H is left alone.",
            source: "u8-dzm-select",
            quote: "Diazomethane picks the acid out of a molecule, because only an O-H that acidic can protonate it. An alcohol O-H is left alone.",
          },
        ],
        example: { source: "u8-dzm-gas", quote: "The only byproduct is N₂ gas, since both nitrogens of CH₂N₂ leave together and everything else ends up in the ester." },
      },
      {
        node: "u8-hydrolysis",
        ideas: [
          {
            text: "Saponification ends at the carboxylate, since the base takes the new acid's proton straight away.",
            mark: "ends at the carboxylate",
            source: "u8-hyd-sapon",
            quote: "Saponification ends at the carboxylate.",
          },
          {
            text: "Saponification cannot run back to the ester because the carboxylate has no leaving group to lose, and its negative charge repels nucleophiles.",
            mark: "the carboxylate has no leaving group to lose",
            source: "u8-hyd-irrev",
            quote: "Nothing pushes it back up to the ester, since it has no leaving group to lose and its negative charge repels nucleophiles.",
          },
          {
            text: "In acid hydrolysis an ester and water give an acid and an alcohol, reversibly, because it is Fischer esterification run backwards.",
            mark: "an acid and an alcohol, reversibly",
            source: "u8-hyd-meet",
            quote: "In acid hydrolysis an ester and water give an acid and an alcohol. It is Fischer esterification run backwards, which is why it is reversible.",
          },
          {
            text: "Saponifying a lactone gives a hydroxy carboxylate, since the leaving O belongs to the same molecule.",
            source: "u8-hyd-lactone",
            quote: "Saponifying a lactone gives a hydroxy carboxylate.",
          },
        ],
        example: { source: "u8-hyd-sapon", quote: "Hydroxide swaps OCH₃ for OH, then the base pulls the acid's proton off straight away." },
      },
      {
        node: "u8-transester",
        ideas: [
          {
            text: "Transesterification swaps the alkoxy group of an ester, so the compound stays an ester with a different alkyl group.",
            mark: "swaps the alkoxy group",
            source: "u8-tre-meet",
            quote: "Transesterification swaps the alkoxy group of an ester.",
          },
          {
            text: "Keep the acyl part and trade the alkoxy part, because the new alcohol only replaces the group on the single-bonded O.",
            source: "u8-tre-propyl",
            quote: "Keep the acyl part and trade the alkoxy part, because the new alcohol only replaces the group on the single-bonded O.",
          },
          {
            text: "It is an equilibrium, so a large excess of the new alcohol drives it.",
            source: "u8-tre-excess",
            quote: "Transesterification is an equilibrium, so a large excess of the new alcohol drives it forward.",
          },
          {
            text: "Alkoxide in its own alcohol gives transesterification, since that alcohol, as the solvent, is in huge excess.",
            source: "u8-tre-base",
            quote: "Alkoxide in its own alcohol gives transesterification.",
          },
        ],
        example: { source: "u8-tre-meet", quote: "Ethanol's O replaces methanol's O on the acyl carbon." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting saponification to run back to the ester.",
        fix: "It ends on the carboxylate, the bottom rung, which has no leaving group to lose.",
        source: "u8-hyd-irrev",
        quote: "Saponification ends at a carboxylate, the bottom rung.",
      },
      {
        mistake: "Swapping the acyl part in a transesterification.",
        fix: "Keep the acyl part and trade the alkoxy part, since the new alcohol only replaces the group on the single-bonded O.",
        source: "u8-tre-propyl",
        quote: "Keep the acyl part and trade the alkoxy part, because the new alcohol only replaces the group on the single-bonded O.",
      },
      {
        mistake: "Alkylating a carboxylate with a tertiary halide.",
        fix: "Use methyl or primary halides only, because SN2 needs an open back side.",
        source: "u8-cxa-halide",
        quote: "Only methyl and primary halides work.",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "Amides, nitriles and CO₂",
    optional: false,
    checkpoint: "u8-quiz-d",
    lessons: [
      {
        node: "u8-amide-hyd",
        ideas: [
          {
            text: "Amides need long heating to hydrolyse because nitrogen is a worse leaving group than an ester's oxygen and donates more into the C=O.",
            mark: "long heating",
            source: "u8-amh-why",
            quote: "That puts amides a rung lower, which is why they need long heating to hydrolyse.",
          },
          {
            text: "Amide hydrolysis gives the acid and the amine. The amine is a base, so in H₃O⁺ it ends up as its ammonium salt.",
            source: "u8-amh-meet",
            quote: "Amide hydrolysis gives the acid and the amine. The amine is a base, so in H₃O⁺ it ends up as its ammonium salt.",
          },
          {
            text: "A peptide bond is an amide, so hydrolysis splits it into the two amino acids.",
            source: "u8-amh-peptide",
            quote: "A peptide bond is an amide, so hydrolysis splits it into the two amino acids.",
          },
          {
            text: "Hydrolysing a lactam gives an amino carboxylate, since the N stays on the same chain when the ring opens.",
            source: "u8-amh-lactam",
            quote: "Hydrolysing a lactam gives an amino carboxylate.",
          },
        ],
        example: { source: "u8-amh-meet", quote: "Water replaces NH₂ on the acyl carbon." },
      },
      {
        node: "u8-nitrile",
        ideas: [
          {
            text: "R-X plus cyanide gives a nitrile one carbon longer, because cyanide's carbon displaces the halide in an SN2 and stays on the chain.",
            mark: "one carbon longer",
            source: "u8-nit-meet",
            quote: "R-X plus cyanide gives a nitrile one carbon longer, because cyanide's carbon displaces the halide in an SN2 and stays on the chain.",
          },
          {
            text: "Heat a nitrile with water and you get the acid, since water adds to the C≡N carbon twice.",
            source: "u8-nit-acid",
            quote: "A nitrile heated with water gives the acid.",
          },
          {
            text: "The amide is the halfway point between nitrile and acid, because one water makes the amide and a second step makes the acid.",
            source: "u8-nit-partial",
            quote: "The amide is the halfway point between nitrile and acid, because one water turns C≡N into C(=O)NH₂ and the acid needs a second step.",
          },
          {
            text: "A Grignard on a nitrile gives a ketone after hydrolysis, since it adds once to make an imine anion that workup turns into C=O.",
            source: "u8-nit-grignard",
            quote: "A Grignard on a nitrile gives a ketone after hydrolysis.",
          },
        ],
        example: { source: "u8-nit-meet", quote: "R-X plus cyanide gives a nitrile one carbon longer, because cyanide's carbon displaces the halide in an SN2 and stays on the chain." },
      },
      {
        node: "u8-decarb",
        ideas: [
          {
            text: "Beta-keto acids lose CO₂ on gentle heating, because the ketone C=O sits beta to the CO₂H and a six-membered cyclic path is open.",
            mark: "Beta-keto acids",
            source: "u8-dec-meet",
            quote: "Beta-keto acids lose CO₂ on gentle heating, because the ketone C=O sits beta to the CO₂H and a six-membered cyclic path is open.",
          },
          {
            text: "Only a CO₂H whose alpha carbon bonds to another C=O carbon (a beta-keto acid or a malonic acid) loses CO₂ easily, since that second C=O is what makes the six-membered cyclic path possible.",
            source: "u8-dec-which",
            quote: "Only a CO₂H whose alpha carbon bonds to another C=O carbon (a beta-keto acid or a malonic acid) loses CO₂ easily, since that second C=O is what makes the six-membered cyclic path possible.",
          },
          {
            text: "Beta-keto acids lose CO₂ easily because their atoms, from the acid H round to the ketone O, can close a six-membered ring.",
            source: "u8-dec-ring",
            quote: "A beta-keto acid can close that six-membered ring, and the open path is what lets it lose CO₂ so easily.",
          },
          {
            text: "The enol does not last, because its O-H proton moves to carbon and leaves a C=O, so the keto form is what you isolate.",
            source: "u8-dec-enol",
            quote: "Its O-H proton moves to carbon and a C=O forms on C2, the carbon that held the OH, so propanone is what you isolate.",
          },
        ],
        example: { source: "u8-dec-meet", quote: "Beta-keto acids lose CO₂ on gentle heating, because the ketone C=O sits beta to the CO₂H and a six-membered cyclic path is open." },
      },
      {
        node: "u8-kolbe-e",
        ideas: [
          {
            text: "In a Kolbe electrolysis two R-CO₂⁻ give R-R and two CO₂, since each loses CO₂ to leave an R radical.",
            mark: "R-R",
            source: "u8-kol-meet",
            quote: "In a Kolbe electrolysis two R-CO₂⁻ give R-R and two CO₂.",
          },
          {
            text: "The R groups double while the carboxyl carbons leave, which is why two ethyls make a four-carbon chain.",
            mark: "the carboxyl carbons leave",
            source: "u8-kol-prop",
            quote: "The R groups double while the carboxyl carbons leave, so two ethyls from propanoate make a four-carbon chain.",
          },
          {
            text: "A mixed Kolbe gives a statistical mixture, because the two kinds of radical pair up at random.",
            source: "u8-kol-mixed",
            quote: "A mixed Kolbe gives a statistical mixture, because the two kinds of radical pair up at random.",
          },
        ],
        example: { source: "u8-kol-prop", quote: "Two ethyl radicals join, which makes four carbons." },
      },
      {
        node: "u8-hunsdiecker",
        ideas: [
          {
            text: "In a Hunsdiecker reaction RCO₂Ag and Br₂ give R-Br, because the carboxyl carbon leaves as CO₂ and Br takes its place.",
            mark: "R-Br",
            source: "u8-hun-meet",
            quote: "In a Hunsdiecker reaction RCO₂Ag and Br₂ give R-Br.",
          },
          {
            text: "One carbon shorter, every time, because the carboxyl carbon leaves as CO₂.",
            source: "u8-hun-count",
            quote: "The product is one carbon shorter every time, because the carboxyl carbon leaves as CO₂.",
          },
          {
            text: "HVZ and Hunsdiecker both use Br₂ on an acid, but only Hunsdiecker shortens the chain, since it loses the carboxyl carbon as CO₂.",
            mark: "only Hunsdiecker shortens the chain",
            source: "u8-hun-vs",
            quote: "Both use Br₂ on an acid, but only Hunsdiecker shortens the chain, because it loses the carboxyl carbon as CO₂.",
          },
        ],
        example: { source: "u8-hun-meet", quote: "The carboxyl carbon leaves as CO₂ and Br goes where it was, so the chain is one carbon shorter." },
      },
    ],
    mistakes: [
      {
        mistake: "Heating an acid whose alpha carbon is not bonded to another C=O carbon (an alpha-keto acid, say) and expecting CO₂ to leave.",
        fix: "The second C=O must sit beta to the CO₂H, as in a beta-keto acid or a malonic acid, since only then can the six-membered cyclic path form.",
        source: "u8-dec-which",
        quote: "Only a CO₂H whose alpha carbon bonds to another C=O carbon (a beta-keto acid or a malonic acid) loses CO₂ easily, since that second C=O is what makes the six-membered cyclic path possible.",
      },
      {
        mistake: "Drawing the enol as the decarboxylation product.",
        fix: "The enol tautomerises, so isolate the keto form.",
        source: "u8-dec-enol",
        quote: "Its O-H proton moves to carbon and a C=O forms on C2",
      },
      {
        mistake: "Keeping the carboxyl carbon in a Hunsdiecker product.",
        fix: "It leaves as CO₂, which makes the product one carbon shorter.",
        source: "u8-hun-count",
        quote: "The product is one carbon shorter every time, because the carboxyl carbon leaves as CO₂.",
      },
      {
        mistake: "Expecting one product from a mixed Kolbe.",
        fix: "Expect a mixture, because the radicals pair at random.",
        source: "u8-kol-mixed",
        quote: "A mixed Kolbe gives a statistical mixture, because the two kinds of radical pair up at random.",
      },
    ],
  },
  {
    id: "e",
    label: "Stage E",
    title: "Reductions, organometallics and routes",
    optional: false,
    checkpoint: "u8-quiz-e",
    lessons: [
      {
        node: "u8-lialh4",
        ideas: [
          {
            text: "LiAlH₄ reduces every rung. Acids and esters end as alcohols. Amides and nitriles hold on to their nitrogen, so they end as amines.",
            mark: "every rung",
            source: "u8-lah-match",
            quote: "LiAlH₄ reduces every rung. Acids and esters end as alcohols. Amides and nitriles hold on to their nitrogen, so they end as amines.",
          },
          {
            text: "LiAlH₄ turns an amide into an amine, because it removes the C=O oxygen and leaves the C-N bond alone.",
            source: "u8-lah-amide",
            quote: "LiAlH₄ takes the C=O oxygen off an amide but leaves the C-N bond alone.",
          },
          {
            text: "Nitriles reduce to primary amines, since two hydrides add across C≡N and leave CH₂ on carbon and NH₂ on nitrogen.",
            source: "u8-lah-nitrile",
            quote: "Nitriles reduce to primary amines, since two hydrides add across C≡N and leave CH₂ on carbon and NH₂ on nitrogen.",
          },
          {
            text: "A lactone reduces to a diol, since it is an ester whose ring O ends as a second OH.",
            source: "u8-lah-lactone",
            quote: "A lactone reduces to a diol.",
          },
        ],
        example: { source: "u8-lah-amide", quote: "LiAlH₄ takes the C=O oxygen off an amide but leaves the C-N bond alone." },
      },
      {
        node: "u8-nabh4",
        ideas: [
          {
            text: "NaBH₄ is for aldehydes and ketones only, because an ester sits too low on the ladder for a mild hydride.",
            mark: "aldehydes and ketones only",
            source: "u8-nab-group",
            quote: "NaBH₄ is for aldehydes and ketones only, because an ester sits too low on the ladder for a mild hydride.",
          },
          {
            text: "In a keto ester, NaBH₄ reduces only the ketone, because the ester sits too low on the ladder for a mild hydride.",
            source: "u8-nab-meet",
            quote: "An ester sits too low on the ladder for it, so only the ketone becomes an alcohol.",
          },
          {
            text: "Swap NaBH₄ for LiAlH₄ and the ester goes too, since LiAlH₄ reduces both groups, the ketone to CH-OH and the ester to CH₂OH.",
            source: "u8-nab-lah",
            quote: "Swap NaBH₄ for LiAlH₄ and the ester goes too, since LiAlH₄ reduces both groups, the ketone to CH-OH and the ester to CH₂OH.",
          },
        ],
        example: { source: "u8-nab-meet", quote: "NaBH₄ reduces the ketone but leaves the ester alone." },
      },
      {
        node: "u8-dibal",
        ideas: [
          {
            text: "One equivalent of DIBAL-H, cold, takes an ester to an aldehyde, because the intermediate holds until workup.",
            mark: "an ester to an aldehyde",
            source: "u8-dib-meet",
            quote: "One equivalent of DIBAL-H, cold, takes an ester to an aldehyde.",
          },
          {
            text: "DIBAL-H stops one step down, while LiAlH₄ goes two, because LiAlH₄ reduces the aldehyde as soon as it forms.",
            mark: "LiAlH₄ goes two",
            source: "u8-dib-ladder",
            quote: "DIBAL-H stops one step down, while LiAlH₄ goes two, because LiAlH₄ reduces the aldehyde as soon as it forms.",
          },
          {
            text: "DIBAL-H on a nitrile gives an aldehyde, since the C=O only appears at workup, after the hydride is gone.",
            source: "u8-dib-nitrile",
            quote: "DIBAL-H on a nitrile gives an aldehyde.",
          },
        ],
        example: { source: "u8-dib-meet", quote: "One hydride adds. In the cold the intermediate holds until workup, which releases the aldehyde." },
      },
      {
        node: "u8-organomet",
        ideas: [
          {
            text: "Esters take two Grignards and give tertiary alcohols, since the ketone formed in between is more reactive than the ester.",
            mark: "two Grignards",
            source: "u8-org-meet",
            quote: "Esters take two Grignards and give tertiary alcohols.",
          },
          {
            text: "Two identical groups on the carbinol carbon is the fingerprint of ester plus Grignard, because both of them came from the same reagent.",
            source: "u8-org-benzoate",
            quote: "Two identical groups on the carbinol carbon is the fingerprint of ester plus Grignard, because both of them came from the same reagent.",
          },
          {
            text: "A Grignard reagent never survives an O-H, because it is a strong base.",
            source: "u8-org-acid",
            quote: "A Grignard reagent never survives an O-H.",
          },
          {
            text: "A formate ester gives a secondary alcohol with two identical groups, since its acyl carbon keeps its H through both additions.",
            source: "u8-org-formate",
            quote: "A formate ester gives a secondary alcohol with two identical groups.",
          },
        ],
        example: { source: "u8-org-meet", quote: "Ketones are more reactive than esters, so a second methyl adds at once." },
      },
      {
        node: "u8-weinreb",
        ideas: [
          {
            text: "Only the Weinreb amide protects the ketone from a second addition, because its chelated intermediate does not collapse until workup.",
            mark: "protects the ketone",
            source: "u8-wei-choose",
            quote: "Only the Weinreb amide protects the ketone from a second addition.",
          },
          {
            text: "Weinreb amide plus Grignard gives a ketone, because a chelate holds the intermediate after one addition and only workup releases the C=O.",
            source: "u8-wei-ketone",
            quote: "Weinreb amide plus Grignard gives a ketone, because a chelate holds the intermediate after one addition and only workup releases the C=O.",
          },
          {
            text: "Weinreb amide plus hydride gives an aldehyde, since the same chelate holds the intermediate after one hydride.",
            source: "u8-wei-aldehyde",
            quote: "Weinreb amide plus hydride gives an aldehyde.",
          },
        ],
        example: { source: "u8-wei-ketone", quote: "A chelate holds the intermediate until workup, which releases the ketone." },
      },
      {
        node: "u8-gilman",
        ideas: [
          {
            text: "Cuprate for the ketone, Grignard for the alcohol, because only the Grignard goes on to add to the ketone.",
            mark: "Cuprate for the ketone",
            source: "u8-gil-choose",
            quote: "Use a cuprate for the ketone and a Grignard for the alcohol, because the cuprate adds once and stops while the Grignard goes on to add to the ketone.",
          },
          {
            text: "Gilman reagents turn acyl chlorides into ketones, since a cuprate does not add to the ketone it makes.",
            source: "u8-gil-meet",
            quote: "Gilman reagents turn acyl chlorides into ketones.",
          },
          {
            text: "A Grignard adds again to the ketone it makes, which is why chemists use a cuprate to stop at the ketone.",
            mark: "a cuprate to stop at the ketone",
            source: "u8-gil-vs",
            quote: "That gives the tertiary alcohol, which is why chemists use a cuprate to stop at the ketone.",
          },
        ],
        example: { source: "u8-gil-vs", quote: "The ketone forms while Grignard is still in the flask, and a second methyl adds to it." },
      },
      {
        node: "u8-synthesis",
        ideas: [
          {
            text: "Count carbons first. CO₂ on a Grignard and cyanide each add one carbon, and oxidation adds none.",
            mark: "Count carbons first",
            source: "u8-syn-carbons",
            quote: "CO₂ on a Grignard and cyanide each add exactly one, so both start one carbon short.",
          },
          {
            text: "Each step needs what the step before made, and the H₃O⁺ workup is a step of its own.",
            source: "u8-syn-order",
            quote: "Each step needs what the step before made.",
          },
          {
            text: "SOCl₂ is the one way up the ladder. From the acyl chloride every other step runs downhill.",
            source: "u8-syn-meet",
            quote: "SOCl₂ is the reagent that climbs from the acid to the acyl chloride.",
          },
          {
            text: "To stop at a ketone from an acyl chloride, use a cuprate, because a Grignard adds to the ketone as well.",
            source: "u8-syn-why-cuprate",
            quote: "A cuprate replaces the Cl and stops at the ketone.",
          },
        ],
        example: { source: "u8-syn-start", quote: "Work backwards." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting a Grignard to stop at the ketone on an ester.",
        fix: "The ketone is more reactive than the ester, so a second equivalent adds at once.",
        source: "u8-org-meet",
        quote: "Ketones are more reactive than esters, so a second methyl adds at once.",
      },
      {
        mistake: "Using LiAlH₄ to stop at an aldehyde.",
        fix: "One cold DIBAL-H stops there. LiAlH₄ goes two steps because it reduces the aldehyde as soon as it forms.",
        source: "u8-dib-ladder",
        quote: "DIBAL-H stops one step down, while LiAlH₄ goes two, because LiAlH₄ reduces the aldehyde as soon as it forms.",
      },
      {
        mistake: "Turning an amide into an alcohol with LiAlH₄.",
        fix: "The C=O becomes CH₂ and the N stays, which leaves an amine.",
        source: "u8-lah-amide",
        quote: "LiAlH₄ takes the C=O oxygen off an amide but leaves the C-N bond alone.",
      },
      {
        mistake: "Adding a Grignard to a free carboxylic acid.",
        fix: "The O-H destroys it first, since a Grignard is a strong base.",
        source: "u8-org-acid",
        quote: "A Grignard reagent never survives an O-H.",
      },
    ],
  },
];

export const U8_GUIDE: UnitGuide = {
  unitId: "u8",
  intro:
    "Carboxylic acids and their derivatives, organised by one ladder: why the acid is an acid, how the tetrahedral intermediate moves a derivative down the ladder, then esters, amides and nitriles, losing CO₂, and the reductions and organometallics that end in whole routes. Read a stage before its lessons, or come back when one trips you up.",
  stages: STAGES,
  examples: U8_GUIDE_EXAMPLES,
  placeholder: true,
};
