/**
 * Unit 6's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 6 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU6.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases of
 * those quotes, nothing more.
 *
 * 2D NMR, UV and topicity (30 Nov 2026) are side quests, so they share a side
 * quest stage. Stages B and C hold the seven lessons added 30 Nov 2026. Later
 * on 30 Nov the stages took the plan's order and quizzes: ¹H NMR opens Stage
 * B, mass spectrometry joined the side quests, and each stage names its quiz. The
 * drawings are generated: u6Guide.figures.ts, by scripts/guide_u6.py, with
 * every number under a molecule computed by the Unit 6 pool script. This file
 * is loaded only when a student opens the Unit 6 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U6_GUIDE_EXAMPLES } from "./u6Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Formula, bonds and carbons",
    optional: false,
    checkpoint: "u6-quiz-a",
    lessons: [
      {
        node: "u6-dou",
        ideas: [
          {
            text: "Closing a ring or adding a pi bond costs the molecule two H, so each is one degree of unsaturation. Benzene has a ring and three C=C, so four.",
            mark: "one degree of unsaturation",
            source: "u6-dou-meet-ring",
            quote: "Each ring and each pi bond is one degree of unsaturation, because each one costs the molecule two H. Benzene has one ring and three C=C, so four.",
          },
          {
            text: "Start from the saturated alkane, CₙH₂ₙ₊₂. A ring or a pi bond costs two H, so every pair of H your formula falls short of means one ring or one pi bond.",
            mark: "one ring or one pi bond",
            source: "u6-dou-c6h10",
            quote: "Count every two missing H as one ring or one pi bond, since closing a ring or adding a pi bond costs two H.",
          },
          {
            text: "Count a halogen as an H. It makes one bond, which puts it in exactly the spot an H would fill.",
            mark: "Count a halogen as an H",
            source: "u6-dou-halogen",
            quote: "A halogen makes one bond where an H would have been, so count it as an H.",
          },
          {
            text: "Nitrogen makes three bonds, one more than a link in a chain needs, so each N has room for an extra H. Add one H to the saturated count for each N.",
            mark: "Add one H to the saturated count for each N",
            source: "u6-dou-nitrogen",
            quote: "A nitrogen makes three bonds, one more than it needs to sit in a chain, so each N adds one H to the saturated count.",
          },
          {
            text: "Four or more degrees should send you looking for a benzene ring first, since its one ring and three pi bonds use exactly four.",
            mark: "looking for a benzene ring first",
            source: "u6-dou-fit-c8h10",
            quote: "One ring and three pi bonds use exactly four, which is why four or more is the cue to look for a benzene ring first.",
          },
        ],
        example: { source: "u6-dou-meet-ring", quote: "Each ring and each pi bond is one degree of unsaturation" },
      },
      {
        node: "u6-ir",
        ideas: [
          {
            text: "Each kind of bond absorbs in its own range, and stiffer bonds and lighter atoms absorb higher. A strong, sharp band from 1670 to 1780 cm⁻¹ is a C=O.",
            mark: "1670 to 1780 cm⁻¹",
            source: "u6-ir-meet",
            quote: "Each kind of bond has its own range because its stiffness and the masses of its atoms set where it absorbs. Stiffer bonds and lighter atoms absorb higher. A strong, sharp band from 1670 to 1780 cm⁻¹ is a C=O.",
          },
          {
            text: "Measure every C=O against the ketone at 1715. Conjugation or an amide's N lends the C=O some single-bond character through resonance, so the weaker bond absorbs lower, toward 1690. An ester's extra O pulls electron density through the sigma bond instead, leaving a shorter, stiffer C=O up near 1735.",
            mark: "toward 1690",
            source: "u6-ir-carbonyl",
            quote: "Read C=O shifts from the 1715 ketone. Conjugation, or an amide's N, shares electrons with the C=O by resonance. That gives the C=O some single-bond character, so the weaker bond absorbs lower, toward 1690. An ester's extra O pulls electron density through the sigma bond instead. The C=O gets shorter and stiffer, and its band climbs toward 1735.",
          },
          {
            text: "Use 3000 cm⁻¹ as the dividing line. More s character makes a C-H shorter and stiffer, so an sp³ C-H sits below the line and alkene and aromatic C-H sit above it. A terminal alkyne C-H has the most s character of all and shows sharp at 3300.",
            mark: "below the line",
            source: "u6-ir-ch",
            quote: "Read the 3000 line. An sp³ C-H sits below it. Alkene and aromatic C-H sit above, because more s character makes a shorter, stiffer bond; a terminal alkyne C-H, with more s character still, is sharp at 3300.",
          },
          {
            text: "Above 1500 cm⁻¹ each band names a bond. Below it the bands crowd too thickly to read one at a time, so you match that stretch, the fingerprint region, as a whole against a known compound's spectrum.",
            mark: "the fingerprint region",
            source: "u6-ir-1500",
            quote: "Read the 1500 line. Above it each band names a bond. Below it lies the fingerprint region, where so many bands crowd together that you match it as a whole pattern.",
          },
          {
            text: "Carboxylic acids pair up through two strong hydrogen bonds, and that smears the O-H band so wide it runs down to 2500 cm⁻¹. Only an acid shows that band alongside a C=O near 1710.",
            draw: "pair",
            mark: "runs down to 2500 cm⁻¹",
            source: "u6-ir-acid",
            quote: "Acid molecules pair up, held by two strong hydrogen bonds, and that spreads the O-H stretch so far it runs down to 2500 cm⁻¹.",
          },
          {
            text: "An NH₂ has two N-H bonds that stretch in step and out of step, so a primary amine shows two N-H bands. A secondary amine has one N-H and one band, and a tertiary amine shows none.",
            mark: "a primary amine shows two",
            source: "u6-ir-amine",
            quote: "Count the N-H bands. A primary amine shows two, since its two N-H bonds stretch in step and out of step; a secondary shows one, a tertiary none.",
          },
          {
            text: "Triple bonds are the stiffest of all, which puts them high, from 2000 to 2500 cm⁻¹. An intense band near 2250 in that window is the C≡N of a nitrile.",
            source: "u6-ir-nitrile",
            quote: "An intense band near 2250 cm⁻¹ is the C≡N of a nitrile, since 2000 to 2500 is where triple bonds absorb.",
          },
        ],
        example: { source: "u6-ir-carbonyl", quote: "Read C=O shifts from the 1715 ketone" },
      },
      {
        node: "u6-cnmr",
        ideas: [
          {
            text: "¹³C NMR looks at the carbons themselves, not at their H, so every carbon environment gives one signal. That counts quaternary carbons and the C=O too.",
            mark: "every carbon environment gives one signal",
            source: "u6-cnmr-meet-count",
            quote: "¹³C NMR reads the carbons themselves, so each carbon environment gives one signal. That includes quaternary carbons as well as the C=O.",
          },
          {
            text: "In a monosubstituted benzene, a mirror through the substituent swaps the two ortho carbons with each other and the two meta carbons with each other. Only ipso and para sit alone on the mirror, so the six ring carbons give four ring signals.",
            mark: "four ring signals",
            source: "u6-cnmr-toluene",
            quote: "A mirror through the substituent pairs the two ortho carbons with each other, the two meta carbons likewise. So a monosubstituted benzene gives four ring signals, one per position from ipso round to para.",
          },
          {
            text: "DEPT-135 sorts carbons by how many H they carry. CH and CH₃ point up, CH₂ points down, and carbons with no H disappear. A peak pointing down can only be a CH₂.",
            mark: "CH and CH₃ point up, CH₂ points down, and carbons with no H disappear",
            source: "u6-cnmr-dept135",
            quote: "DEPT-135 sorts carbons by H count. CH and CH₃ point up, CH₂ points down, and carbons with no H disappear, so a peak pointing down always means a CH₂.",
          },
          {
            text: "Because DEPT-90 keeps only the CH carbons, whatever peak survives belongs to a carbon with exactly one H.",
            source: "u6-cnmr-dept90",
            quote: "any peak left belongs to a carbon with exactly one H",
          },
        ],
        example: { source: "u6-cnmr-isomer", quote: "Isomers with one formula can differ in ¹³C signal count, because symmetry decides how many carbon environments each one has." },
      },
    ],
    mistakes: [
      {
        mistake: "Counting the oxygen atoms when working out degrees of unsaturation.",
        fix: "Leave O out. It makes two bonds, so it can sit in a chain without changing how many H the carbons carry.",
        source: "u6-dou-ester",
        quote: "Oxygen does not enter the count",
      },
      {
        mistake: "Reading an ether's oxygen as an O-H band.",
        fix: "An ether's O sits between two carbons and carries no H, so the 3400 to 3650 region stays empty.",
        source: "u6-ir-alcohol",
        quote: "An ether has the same O but no O-H, so it shows no band there.",
      },
      {
        mistake: "Leaving out carbons with no H in a ¹³C count.",
        fix: "Count them anyway. A C=O and a quaternary carbon each give a ¹³C peak.",
        source: "u6-cnmr-xylene",
        quote: "have no H, yet they still give a ¹³C signal.",
      },
      {
        mistake: "Expecting the ¹H and ¹³C signal counts to match.",
        fix: "A quaternary carbon shows only in ¹³C, so the two counts can differ.",
        source: "u6-cnmr-neopentane",
        quote: "¹H and ¹³C counts can differ, because a quaternary carbon shows only in ¹³C.",
      },
    ],
  },
  // Stages B and C, added 30 Nov 2026 with the seven new lessons (UNIT-6-PLAN).
  {
    id: "b",
    label: "Stage B",
    title: "Proton spectrum",
    optional: false,
    checkpoint: "u6-quiz-b",
    lessons: [
      {
        node: "u6-hnmr",
        ideas: [
          {
            text: "H in the same surroundings give one signal. If no mirror or rotation swaps two groups, their surroundings differ and each gets a signal of its own.",
            mark: "one signal",
            source: "u6-hnmr-meet-count",
            quote: "Each set of equivalent H gives one signal. Look for a mirror or a rotation that swaps two groups; if none does, their surroundings differ, so they give separate signals.",
          },
          {
            text: "The area under each signal grows with the number of H that made it, so count every H in each set before you reduce to the smallest whole-number ratio.",
            mark: "count every H in each set",
            source: "u6-hnmr-ratio-ether",
            quote: "Integration is proportional to the number of H in each set, so every H counts.",
          },
        ],
        example: { source: "u6-hnmr-symmetry", quote: "A mirror through the C=O swaps pentan-3-one's two ethyl groups, so they count as one environment." },
      },
      {
        node: "u6-split",
        ideas: [
          {
            text: "When n H sit on the carbons next door, a signal splits into n + 1 lines, with heights that follow Pascal's triangle.",
            mark: "n + 1 lines",
            source: "u6-split-meet",
            quote: "A signal next to n H on neighbouring carbons splits into n + 1 lines.",
          },
          {
            text: "Count only the H on the carbons next door, never the set's own. That is why chloroethane's CH₃ is a triplet, not a quartet.",
            source: "u6-split-why-own",
            quote: "Count only the H on the neighbouring carbons, never the H of the set itself.",
          },
          {
            text: "An isopropyl CH has two CH₃ next door, six H in all, which splits it into seven lines, a septet.",
            source: "u6-hnmr-septet",
            quote: "A signal splits into n + 1 lines, n being the H on neighbouring carbons. An isopropyl CH has two CH₃ next door, six H, which makes it a septet.",
          },
          {
            text: "When the couplings on both sides are about the same size, the n + 1 rule adds the neighbors together. In 1-chloropropane that means five neighbors for the middle CH₂ and six lines.",
            draw: "sextet",
            source: "u6-hnmr-sextet",
            quote: "Neighbours on both sides add up under the n + 1 rule when the couplings are similar, so the middle CH₂ counts five H and shows six lines.",
          },
          {
            text: "An O or a C=O carbon carries no H, so the groups on its two sides do not split each other.",
            source: "u6-split-why-o",
            quote: "An O or a C=O carbon carries no H, so groups on either side of one do not split each other.",
          },
        ],
        example: { source: "u6-split-why-own", quote: "Count only the H on the neighbouring carbons, never the H of the set itself." },
      },
      {
        node: "u6-shift",
        ideas: [
          {
            text: "The ppm scale grows to the left. Downfield, deshielded and further left all mean less electron density around the H.",
            mark: "less electron density around the H",
            source: "u6-shift-meet",
            quote: "Downfield, deshielded and further left all mean the same thing: less electron density around the H.",
          },
          {
            text: "An electronegative atom such as Cl or O on a carbon pulls electron density off that carbon's H, so they sit further left.",
            source: "u6-shift-clpr",
            quote: "An electronegative atom on a carbon pulls electron density away from that carbon's H.",
          },
          {
            text: "An aldehyde H sits on the C=O carbon itself, which puts it far to the left, where few other signals land.",
            source: "u6-shift-aldehyde",
            quote: "The aldehyde H sits on the C=O carbon itself.",
          },
          {
            text: "Shift is the tool for when splitting cannot tell two groups apart, such as the two CH₃ singlets of methyl acetate.",
            source: "u6-shift-ester-o",
            quote: "When splitting cannot help, shift can.",
          },
        ],
        example: { source: "u6-shift-clpr", quote: "Less density means less shielding, so those H sit further left." },
      },
    ],
    mistakes: [
      {
        mistake: "Giving each ethyl group of a symmetric molecule its own signals.",
        fix: "Look for a mirror first. In pentan-3-one the two ethyls match, so count them once.",
        source: "u6-hnmr-symmetry",
        quote: "Symmetry cuts the signal count",
      },
      {
        mistake: "Counting a set's own H when you work out its splitting.",
        fix: "Cover the set you are reading and count only its neighbors.",
        source: "u6-split-why-own",
        quote: "Count only the H on the neighbouring carbons, never the H of the set itself.",
      },
      {
        mistake: "Reading downfield as more shielded.",
        fix: "Turn it round. Downfield is a larger ppm and a deshielded H.",
        source: "u6-shift-meet",
        quote: "The ppm scale grows to the left.",
      },
      {
        mistake: "Using shift to count neighbors.",
        fix: "Shift reads what sits on the carbon. The neighbors' H set the splitting instead.",
        source: "u6-shift-why-ewg",
        quote: "Shift reads an H's surroundings.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Structure determination",
    optional: false,
    checkpoint: "u6-quiz-c",
    lessons: [
      {
        node: "u6-pieces",
        ideas: [
          {
            text: "Signals that split each other belong to one piece. A 3 H triplet beside a 2 H quartet is an ethyl group.",
            mark: "an ethyl group",
            source: "u6-pc-meet-ethyl",
            quote: "A 3 H triplet and a 2 H quartet are the two halves of an ethyl group.",
          },
          {
            text: "A 6 H doublet with a 1 H septet is an isopropyl, two CH₃ on one CH.",
            source: "u6-pc-isopropyl",
            quote: "A 6 H doublet with a 1 H septet is an isopropyl group: two CH₃ on one CH.",
          },
          {
            text: "One 9 H singlet is a tert-butyl, three CH₃ on a carbon with no H.",
            source: "u6-pc-tbu",
            quote: "A 9 H singlet is a tert-butyl group: three CH₃ on a carbon that carries no H.",
          },
          {
            text: "Atoms with no H give no ¹H signal, so add the pieces up and compare them with the formula to find what is missing.",
            source: "u6-pc-why-sum",
            quote: "Add the pieces up and compare with the formula to find them.",
          },
        ],
        example: { source: "u6-pc-match", quote: "Each common piece has its own pattern." },
      },
      {
        node: "u6-isomers",
        ideas: [
          {
            text: "Read IR first. One band can rule out a whole family, such as every alcohol, before you count a single signal.",
            mark: "Read IR first",
            source: "u6-iso-c3h8o",
            quote: "Read IR first.",
          },
          {
            text: "Symmetry decides how many carbon environments an isomer has, so isomers of one formula can give very different ¹³C counts.",
            source: "u6-iso-xylene",
            quote: "Isomers of one formula can give very different ¹³C counts, because symmetry decides how many carbon environments each has.",
          },
          {
            text: "Same signal count and same splitting do not prove the same compound. When two isomers split alike, shift settles it.",
            source: "u6-iso-ester",
            quote: "When two isomers share a splitting pattern, shift settles it.",
          },
        ],
        example: { source: "u6-iso-c3h8o", quote: "No O-H band rules out both alcohols at once" },
      },
      {
        node: "u6-solve",
        ideas: [
          {
            text: "Start from the formula and its degrees of unsaturation. Find the groups, turn signals into pieces, join them by splitting, and use shift last.",
            mark: "Start from the formula",
            source: "u6-solve-first",
            quote: "Start from the formula.",
          },
          {
            text: "Zero degrees of unsaturation means no ring and no pi bond, so an O can only be an alcohol or an ether.",
            source: "u6-solve-why-dou",
            quote: "Zero means no ring and no pi bond, so the O can only be an alcohol or an ether.",
          },
          {
            text: "Turn each set of signals into a piece, then check the pieces against the formula. Whatever is left over carries no H.",
            source: "u6-solve-scaffold",
            quote: "Turn each signal set into a piece, then add the pieces and compare with the formula.",
          },
        ],
        example: { source: "u6-solve-order", quote: "Work from the formula out" },
      },
      {
        node: "u6-rxn-spectra",
        ideas: [
          {
            text: "Compare the two formulas before any spectrum. What was added or lost says what kind of reaction ran.",
            mark: "Compare the two formulas",
            source: "u6-rx-meet",
            quote: "Compare the two formulas before any spectrum.",
          },
          {
            text: "A new group brings its band with it, and a group that reacted takes its band away.",
            source: "u6-rx-ir-change",
            quote: "A new group brings its band with it.",
          },
          {
            text: "A lost band proves a group reacted. When an alcohol is oxidized, the O-H band at 3400 to 3650 cm⁻¹ goes.",
            source: "u6-rx-why-oh",
            quote: "A lost band is proof a group reacted.",
          },
        ],
        example: { source: "u6-rx-draw-ketone", quote: "so the count alone cannot show the change" },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting every atom to give a ¹H signal.",
        fix: "A C=O, an O or a carbon with no H gives none. The formula shows them.",
        source: "u6-pc-why-sum",
        quote: "Atoms with no H, such as a C=O, an O or a carbon with four carbons on it, give no ¹H signal.",
      },
      {
        mistake: "Calling two isomers the same compound because they split the same way.",
        fix: "Check where the signals sit before you decide.",
        source: "u6-iso-why",
        quote: "Check where the signals sit before you decide.",
      },
      {
        mistake: "Starting a structure problem from the biggest ¹H signal.",
        fix: "Start from the formula and its degrees of unsaturation. Integration means nothing until it is scaled to the formula.",
        source: "u6-solve-first",
        quote: "Start from the formula.",
      },
      {
        mistake: "Taking an unchanged ¹³C count to mean nothing reacted.",
        fix: "Look at the IR: a lost O-H band and a new C=O band show the change.",
        source: "u6-rx-draw-ketone",
        quote: "The IR can: the O-H band goes and a C=O band appears.",
      },
    ],
  },
  {
    id: "d",
    label: "Side quests",
    title: "Mass spectrometry, 2D NMR, UV and topicity",
    optional: true,
    checkpoint: null,
    lessons: [
      {
        node: "u6-ms",
        ideas: [
          {
            text: "Knock one electron off the intact molecule and you have the molecular ion. Nothing has broken away, so its m/z is the molecular mass.",
            mark: "the molecular mass",
            source: "u6-ms-meet-mplus",
            quote: "The molecular ion is the intact molecule with one electron removed, which is why its m/z is the molecular mass.",
          },
          {
            text: "Bromine comes as ⁷⁹Br and ⁸¹Br in nearly equal amounts, so one Br gives two molecular ion peaks, two units apart and almost the same height.",
            mark: "almost the same height",
            source: "u6-ms-br",
            quote: "One Br gives two molecular ion peaks two units apart at nearly the same height, because ⁷⁹Br is about as common as ⁸¹Br.",
          },
          {
            text: "Because about three quarters of chlorine is ³⁵Cl and a quarter is ³⁷Cl, a compound with one Cl shows an M+2 peak about a third the height of M.",
            source: "u6-ms-cl",
            quote: "One Cl gives an M+2 peak about a third the height of M, since ³⁵Cl is about three quarters of chlorine and ³⁷Cl a quarter.",
          },
          {
            text: "Nitrogen's own mass, 14, is even, but each N brings one extra H into the formula, so one N tips the total to odd. That is the nitrogen rule. An odd molecular ion means an odd number of nitrogens.",
            mark: "an odd number of nitrogens",
            source: "u6-ms-nitrogen",
            quote: "The nitrogen rule says an odd molecular ion means an odd number of nitrogens. Nitrogen's own mass, 14, is even, but each N brings one extra H to the formula, so one N tips the total to odd.",
          },
          {
            text: "Each carbon has about a 1% chance of being ¹³C, so the small M+1 peak grows with the number of carbons.",
            source: "u6-ms-m1",
            quote: "Each carbon has about a one percent chance of being ¹³C, so M+1 grows with the carbon count.",
          },
          {
            text: "Alpha cleavage breaks a bond to the C=O carbon. The C=O piece keeps the charge as an acylium ion, R-C≡O⁺.",
            mark: "Alpha cleavage",
            source: "u6-ms-alpha",
            quote: "Alpha cleavage breaks a bond to the C=O carbon. The C=O piece keeps the charge as an acylium ion, R-C≡O⁺, which resonance holds steady.",
          },
          {
            text: "McLafferty needs an H three carbons from the C=O. That H moves to the O, the α-β bond breaks, and the enol piece shows at an even m/z.",
            draw: "mclafferty",
            mark: "McLafferty",
            source: "u6-ms-mclafferty",
            quote: "An even-mass fragment from a molecule with no N is the McLafferty sign.",
          },
        ],
        example: { source: "u6-ms-br", quote: "One Br gives two molecular ion peaks two units apart at nearly the same height, because ⁷⁹Br is about as common as ⁸¹Br." },
      },
      {
        node: "u6-uv",
        ideas: [
          {
            text: "Every pi bond you add to a conjugated system narrows the HOMO-LUMO gap. A narrower gap takes less energy to cross, so the molecule absorbs at a longer wavelength.",
            mark: "longer wavelength",
            source: "u6-uv-meet",
            quote: "Each pi bond added to a conjugated system narrows the HOMO-LUMO gap. Less energy then lifts an electron across it, so the absorption moves to longer wavelength.",
          },
          {
            text: "Conjugated pi bonds alternate with single bonds. An sp³ carbon has no p orbital, so one sitting between two pi bonds breaks the overlap and leaves them isolated.",
            mark: "no p orbital",
            source: "u6-uv-conj-diene",
            quote: "Conjugated pi bonds alternate with single bonds. One sp³ carbon in between isolates them, because it has no p orbital to carry the overlap across.",
          },
          {
            text: "A C=O's pi bond is built from p orbitals, the same as a C=C's, which lets it join a conjugated system when only one single bond separates it from the next pi bond.",
            source: "u6-uv-enone",
            quote: "it conjugates like a C=C does when only one single bond separates it from the next pi bond",
          },
        ],
        example: { source: "u6-uv-not", quote: "Look between the pi bonds. A single bond alone lets them conjugate, while an sp³ carbon isolates them" },
      },
      {
        node: "u6-topicity",
        ideas: [
          {
            text: "Test a pair of H by swapping each for D, one at a time. The same compound both times means homotopic H, which always share one signal.",
            mark: "swapping each for D",
            source: "u6-top-meet",
            quote: "Test a pair of H by swapping each for D, one at a time.",
          },
          {
            text: "Enantiotopic H give mirror-image compounds when swapped. Their surroundings are mirror images, so in an ordinary solvent they share one signal.",
            source: "u6-top-signals",
            quote: "Enantiotopic H share one signal in an ordinary solvent, because their surroundings are mirror images.",
          },
          {
            text: "Next to a stereocenter, no symmetry swaps the two H of a CH₂. They are diastereotopic and can give two signals.",
            source: "u6-top-why",
            quote: "Next to a stereocentre, the two H of a CH₂ never trade places by any symmetry.",
          },
        ],
        example: { source: "u6-top-enantio", quote: "When the two swaps give mirror images, the H are enantiotopic." },
      },
      {
        node: "u6-2d",
        ideas: [
          {
            text: "COSY pairs up H that couple to each other. Coupling runs between H on neighboring carbons, so in a chain the pairs are H on bonded carbons.",
            mark: "H on bonded carbons",
            source: "u6-2d-meet-cosy",
            quote: "COSY pairs H that couple, which for a chain means H on bonded carbons.",
          },
          {
            text: "Every HSQC cross peak starts at an H and lands on the carbon it sits on, so carbons without H are missing.",
            mark: "carbons without H are missing",
            source: "u6-2d-hsqc-count",
            quote: "HSQC links each H to the carbon it sits on, which is why carbons without H are missing.",
          },
          {
            text: "Because HMBC reaches two or three bonds out from an H, it can connect pieces across a C=O.",
            source: "u6-2d-hmbc",
            quote: "HMBC reaches two or three bonds from an H, which is how it connects pieces across a C=O.",
          },
        ],
        example: { source: "u6-2d-hsqc-count", quote: "HSQC links each H to the carbon it sits on, which is why carbons without H are missing." },
      },
    ],
    mistakes: [
      {
        mistake: "Looking for a COSY cross peak from a singlet.",
        fix: "COSY shows only H that couple, and since nothing couples to a singlet, expect no cross peak from it.",
        source: "u6-2d-cosy-none",
        quote: "A singlet in ¹H has no partner in COSY, because nothing couples to it.",
      },
      {
        mistake: "Expecting a C=O carbon in HSQC.",
        fix: "HSQC only sees carbons that carry an H, so a carbon with none never appears there and HMBC has to place it.",
        source: "u6-2d-hsqc-none",
        quote: "A carbon with no H is invisible in HSQC, so HMBC has to place it instead.",
      },
      {
        mistake: "Counting every C=C toward the wavelength.",
        fix: "Only pi bonds joined in one conjugated system shrink the gap together. An isolated C=C absorbs like a lone alkene, so it adds nothing to the wavelength.",
        source: "u6-uv-ring",
        quote: "Counting C=C is not enough. Only pi bonds in one conjugated system shrink the HOMO-LUMO gap, so only they lengthen the wavelength.",
      },
      {
        mistake: "Treating the two H of every CH₂ as one signal.",
        fix: "Look for a stereocenter. Beside one, the two H are diastereotopic and can differ.",
        source: "u6-top-why",
        quote: "They are diastereotopic, and their signals can differ.",
      },
    ],
  },
];

export const U6_GUIDE: UnitGuide = {
  unitId: "u6",
  intro:
    "This unit is about reading a structure off its data. You count degrees of unsaturation from the formula, read the IR, ¹³C and ¹H spectra, then put the pieces together into one molecule.",
  stages: STAGES,
  examples: U6_GUIDE_EXAMPLES,
  placeholder: true,
};
