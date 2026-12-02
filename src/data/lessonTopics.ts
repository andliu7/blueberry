/**
 * Which validated reactions belong under which written section.
 *
 * The lessons were written first and the reaction data generated later, so the
 * join lives here rather than in either file. A section with no families is
 * prose only, which is right for the overview: it is the page that explains why
 * the others are grouped as they are.
 */
export const SECTION_FAMILIES: Record<string, string[]> = {
  overview: [],
  addition: ["carbonyls/addition"],
  substitution: ["derivatives/substitution"],
  reduction: ["carbonyls/reduction", "derivatives/reduction"],
  oxidation: ["alcohols-ethers/oxidation"],
  nitrogen: ["carbonyls/imine-enamine", "nitriles/formation", "nitriles/hydrolysis", "nitriles/reduction"],
  cycles: ["carbonyls/protecting-groups", "derivatives/hydrolysis"],
  alcohols: [
    "alcohols-ethers/substitution",
    "alkenes/elimination",
    "alkenes/epoxidation",
    "alkenes/epoxide-opening",
  ],
  dienes: ["dienes/conjugate-addition", "dienes/diels-alder", "alkenes/substitution"],
  aromatics: ["aromaticity/eas", "aromaticity/nas", "aromaticity/huckel"],
  amines: ["amines/diazonium", "amines/substitution", "carbohydrates/oxidation"],
  enolate: [
    "enolates/aldol",
    "enolates/claisen",
    "enolates/michael",
    "enolates/halogenation",
    "enolates/decarboxylation",
    "enolates/annulation",
  ],
};

/**
 * Which written section a reaction family belongs under.
 *
 * The reverse of the map above, built once. The search index needs it to turn
 * a reaction into a link, and computing it per query would be rebuilding the
 * same eleven entries on every keystroke.
 */
const FAMILY_SECTION = new Map<string, string>(
  Object.entries(SECTION_FAMILIES).flatMap(([section, families]) =>
    families.map((family) => [family, section] as const),
  ),
);

/** The section a reaction should open under, or the overview if it has none. */
export const sectionForFamily = (family: string) => FAMILY_SECTION.get(family) ?? "overview";

/**
 * The written sections of the CHEM241 lessons, in course order.
 *
 * Lifted out of `LessonsPage` when the dashboard needed the same list. Two
 * copies of twelve titles is two copies that drift, and the one that drifts is
 * always the one nobody is looking at.
 *
 * Content only. Which photograph a section carries, which reaction families sit
 * under it and which poster its video uses all stay in the page, because they
 * are presentation and the dashboard has no use for them.
 */
export interface LessonTopic {
  id: string;
  label: string;
  title: string;
  lead: string;
  mechanism: string;
  difference: string;
  /** The study deck that drills this lesson. Absent where no deck covers it yet
      (S3 round 4: Dienes, Aromaticity, Alcohols and Amines pointed at "Every carbonyl
      reaction", which does not teach them, so the link sent students to the wrong deck). */
  deck?: string;
  examples: string[][];
}

export const LESSON_TOPICS: LessonTopic[] = [
{id:"overview",label:"Overview",title:"Read the carbonyl before choosing a reagent.",lead:"A nucleophile attacks the electron-poor carbonyl carbon and the pi electrons move to oxygen.",mechanism:"Aldehydes and ketones add and stop because nothing can leave. Acid derivatives add, then eliminate a leaving group through a tetrahedral intermediate.",difference:"Ask first: add and stop, or add then eliminate?",deck:"carbonyl-all",examples:[["NaBH4 on acetophenone","MeOH | 0 C to room temperature","1-Phenylethanol","carbonyl_nabh4-ketone.svg"],["Gilman on benzoyl chloride","Me2CuLi | Et2O | -78 C","Acetophenone","carbonyl_gilman.svg"]]},
{id:"alcohols",label:"Alcohols & ethers",title:"Turn a bad leaving group into a good one.",lead:"OH will not leave. Almost everything in Chapters 17 and 18 is a way of changing that, either by protonating it into water or by converting it into something that goes willingly.",mechanism:"Protonation gives water as the leaving group and an SN1 or E1 path. PBr3 and SOCl2 avoid the carbocation entirely, which matters for a primary alcohol that would otherwise rearrange. Epoxides are the exception: a three-membered ring is strained enough to open without any of the help.",difference:"Ask whether a carbocation is allowed to form. If it is not, you need the reagent that skips it.",examples:[]},
{id:"dienes",label:"Dienes & Diels-Alder",title:"Two double bonds one bond apart stop acting like two double bonds.",lead:"Conjugation spreads the electrons over four carbons, and everything that follows comes from that: allylic stability, 1,4-addition, and a cycloaddition that builds a ring in one step.",mechanism:"Adding to a conjugated diene gives an allylic cation shared over three carbons, so two products come out of one intermediate. The Diels-Alder skips intermediates entirely: four pi electrons from the diene and two from the dienophile, one concerted step.",difference:"Cold traps the 1,2 product; warm and reversible settles on the 1,4. Temperature is the variable, not the reagent.",examples:[]},
{id:"aromatics",label:"Aromaticity",title:"Benzene substitutes where an alkene would add.",lead:"Cyclic, planar, fully conjugated, 4n+2 pi electrons. All four conditions, or it is not aromatic, and the exceptions are where the exam questions live.",mechanism:"An electrophile is attacked by the ring to give a cation that is no longer aromatic, then a proton is lost to restore the sextet. Getting the aromaticity back is worth more than the second sigma bond that addition would have given.",difference:"The reagent decides the electrophile; substituents already on the ring decide where it lands.",examples:[]},
{id:"addition",label:"Addition",title:"Nucleophilic addition: the new group stays.",lead:"A nucleophile goes onto the carbonyl carbon and oxygen becomes an alkoxide. It stops because nothing on that carbon can leave.",mechanism:"Hydride, cyanide, acetylide, Grignard reagent, and water make the same opening move. The alkoxide then needs a proton source, so acidic workup is a real step.",difference:"The reagent decides the group added; the substrate decides the alcohol class.",deck:"carbonyl-addition",examples:[["Cyanohydrin formation","NaCN | H2O | pH about 10","Acetone cyanohydrin","carbonyl_cyanohydrin.svg"],["Wittig olefination","Ph3P=CH2 | THF","Styrene","carbonyl_wittig.svg"],["Grignard addition","CH3MgBr; then H3O+","1-Phenylethanol","carbonyl_var_grignard-add_8.svg"]]},
{id:"substitution",label:"Acyl substitution",title:"Acyl substitution: the nucleophile adds, then a group leaves.",lead:"A nucleophile adds to an acid derivative, then oxygen comes back down and pushes a leaving group out.",mechanism:"This is addition then elimination through a tetrahedral intermediate. Reactivity follows leaving-group ability: acid chloride, anhydride, ester, then amide.",difference:"A chloride, ester oxygen, or anhydride group can leave; that is why this substitutes.",deck:"carbonyl-acyl-substitution",examples:[["Acetylation of vanillin","Ac2O | NaOH | H2O","Vanillin acetate","carbonyl_vanillin-acetylation.svg"],["Anhydride formation","Acetyl chloride | acetate | pyridine","Acetic anhydride","carbonyl_anhydride.svg"],["Nitrile hydrolysis","H3O+ | heat","Benzoic acid","carbonyl_nitrile-acidic.svg"]]},
{id:"reduction",label:"Reduction",title:"Hydride adds; conditions decide where it stops.",lead:"NaBH4 is gentle, LiAlH4 takes esters to alcohols, and DIBAL-H at -78 C stops at an aldehyde.",mechanism:"Hydride addition makes an alkoxide that is protonated during workup. Clemmensen and Wolff-Kishner instead remove the carbonyl oxygen entirely to make CH2.",difference:"Temperature is part of the answer for DIBAL-H.",deck:"carbonyl-reduction",examples:[["Ester to alcohol","LiAlH4; then H3O+","Benzyl alcohol","carbonyl_lialh4-ester.svg"],["Ester to aldehyde","DIBAL-H | -78 C; then H3O+","Benzaldehyde","carbonyl_dibal.svg"],["Carbonyl to CH2","Zn(Hg) | conc. HCl | heat","Ethylbenzene","carbonyl_clemmensen.svg"]]},
{id:"oxidation",label:"Oxidation",title:"Water decides whether a primary alcohol keeps going.",lead:"A secondary alcohol oxidizes to a ketone. A primary alcohol gives an aldehyde with PCC or a carboxylic acid with Jones.",mechanism:"PCC is anhydrous, so it stops at the aldehyde. Jones is aqueous: the aldehyde hydrates and is oxidized again.",difference:"PCC versus Jones follows from whether water is present.",deck:"carbonyl-oxidation",examples:[["Primary alcohol to aldehyde","PCC | CH2Cl2 | anhydrous","Benzaldehyde","carbonyl_pcc.svg"],["Primary alcohol to acid","CrO3 | H2SO4 | H2O","Benzoic acid","carbonyl_jones-primary.svg"],["Secondary alcohol to ketone","CrO3 | H2SO4 | H2O","Acetone","carbonyl_jones.svg"]]},
{id:"nitrogen",label:"Nitrogen",title:"An amine attacks; the final proton determines the product.",lead:"Primary amines form imines. Secondary amines form enamines because the iminium must lose a proton from carbon, not nitrogen.",mechanism:"An amine adds, proton transfers make water into a leaving group, water leaves, and the iminium loses its final proton. Every step is reversible under aqueous acid.",difference:"Enamines make the alpha carbon nucleophilic without directly making an enolate.",deck:"carbonyl-catalysis",examples:[["Imine formation","Primary amine | H+ cat. | pH 4-5","N-Methyl benzaldimine","carbonyl_imine.svg"],["Enamine alkylation","Pyrrolidine; then RX; then H3O+","alpha-Alkylated ketone","carbonyl_enamine-alkylation.svg"]]},
{id:"enolate",label:"Enolates",title:"Deprotonate alpha and the carbonyl changes sides.",lead:"Every reaction so far had something attacking the carbonyl carbon. Take a proton off the carbon next to it and that carbon becomes the nucleophile instead.",mechanism:"Base removes an alpha proton to give an enolate, stabilised by resonance onto oxygen. The carbon end is what reacts: with another carbonyl it gives an aldol, with an ester a Claisen, with an enone a Michael addition.",difference:"Ask which carbon is nucleophilic. Alpha carbon means enolate chemistry; the carbonyl carbon means everything in the sections above.",deck:"carbonyl-all",examples:[]},
{id:"amines",label:"Amines & sugars",title:"Nitrogen as the nucleophile, then everything at once.",lead:"Amines do what you would expect of a nucleophile with a lone pair. What is new is the diazonium salt, which turns an amine into the best leaving group in the course.",mechanism:"Nitrous acid at zero degrees converts a primary aromatic amine into a diazonium ion. Nitrogen gas leaving is irreversible, so Sandmeyer and Schiemann can put a halide exactly where electrophilic substitution would not have directed one. Periodic acid cleaves between adjacent alcohols, which is how a sugar's ring size gets worked out.",difference:"Diazonium chemistry is a way of placing a substituent, not a way of making an amine.",examples:[]},
{id:"cycles",label:"Cycles & acids",title:"Make a ring, protect a carbonyl, or follow the acyl map.",lead:"Alcohol addition gives hemiacetals and, under acid, acetals. An internal alcohol can attack its own carbonyl to make the cyclic hemiacetal found in Haworth projections.",mechanism:"Carboxylic acids are poor electrophiles because OH is a poor leaving group. Convert them to a more reactive derivative before acyl substitution.",difference:"Fischer-to-Haworth makes a C-O bond; enolate chemistry makes a C-C bond.",deck:"carbonyl-acids",examples:[["Cyclic hemiacetal","H+ cat. | intramolecular","Cyclic hemiacetal","carbonyl_cyclic-hemiacetal.svg"],["Fischer esterification","ROH | H+ cat. | remove water","Ester","carbonyl_fischer.svg"],["Acid to acid chloride","SOCl2 | pyridine","Acid chloride","carbonyl_socl2.svg"]]}
];
