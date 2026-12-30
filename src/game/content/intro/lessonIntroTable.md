# Lesson intros: the reviewed table

The intro screen every Orgo II lesson opens on reads from this file
(scripts/gen_lesson_intro.py turns it into lessonIntro.generated.ts; do not
edit that file). One block per lesson:

- **learn**: "Today you'll learn", 2 or 3 items split by `|`, each under 60 characters.
- **how**: "How it works", one or two short sentences, under 160 characters. A
  general rule that is true for every case the lesson covers, never one
  question's answer.
- **keep** (optional): "Keep in mind" chip ids from keepInMind.ts. Leave it
  out and the generator picks them from the lesson's own questions, then
  applies the relevance rules in the script (a pKa lesson always gets Acidity,
  an anion lesson never gets Carbocation, and so on).

Checked for accuracy 5 Dec 2026 against the lessons' own content. This is the
place for the owner to change a line: edit it here and rerun
`PYTHONIOENCODING=utf-8 python scripts/gen_lesson_intro.py`.
Text rules: plain, short, no em dashes, no "not X but Y".

## u1-allylic · Allylic/resonance delocalization
- learn: Spot an allylic carbon | Slide the pi pair to a new spot | See one charge shared by two carbons
- how: A charge next to a C=C can spread onto the far end of the pi bond. The real ion is a blend of both drawings.

## u1-rank-cation · Carbocation stability
- learn: Count the carbons on C⁺ | Spot resonance with a C=C or ring | Rank a set from best to worst
- how: Alkyl groups on C⁺ donate density, so 3° beats 2° beats 1°. A C=C or ring right next to C⁺ also shares the charge.

## u1-rank-anion · Carbanion stability
- learn: Why alkyl groups hurt a carbanion | Resonance still steadies the charge | More s character holds a charge closer
- how: Alkyl groups push density onto a carbon that already has too much, so the cation trend flips. Resonance and s character still help.
- keep: carbanion, resonance, ewg-edg

## u1-rank-radical · Radical stability
- learn: A radical has seven valence electrons | Alkyl groups help, as they do for C⁺ | Allylic and benzylic resonance
- how: Alkyl groups help radicals as they help cations. Resonance counts for more, so allylic and benzylic radicals rank first.

## u1-12v14 · 1,2- vs 1,4-addition of HX
- learn: One allylic cation, two places to attack | The 1,2 product and the 1,4 product | Which one cold or warm gives
- how: Protonation gives an allylic cation with + on two carbons. Cold keeps the faster 1,2 product; warm lets the more stable alkene win.

## u1-kvt · Kinetic vs thermodynamic control
- learn: The kinetic product forms fastest | The thermodynamic product is most stable | Cold favors kinetic, warm favors stable
- how: Cold, the products can't go back, so the faster one stays. Warm, they re-form the cation and the mix drifts to the more stable one.

## u1-energy-diagram · Energy diagrams and reaction coordinate
- learn: Read a hump as how fast | Read a well as how stable | Lower hump is kinetic, deeper well is thermodynamic
- how: The height of the hump sets how fast a product forms. The depth of its well sets how stable it is.
- keep: kinetic-thermo, carbocation

## u1-hx-dienes · HX addition to dienes
- learn: Find the best allylic cation | Place the 1,2 and 1,4 products | Use the temperature to pick the major product
- how: H⁺ adds to the end carbon that gives the best allylic cation. Then the temperature decides between the 1,2 and 1,4 products.

## u1-x2 · X₂ addition to dienes
- learn: X adds to an end carbon first | The 1,2 and 1,4 dihalides | Which one warm conditions favor
- how: Br₂ or Cl₂ adds X to one end, leaving an allylic cation. X⁻ then adds at either end, just as with HX.

## u1-nbs · Allylic halogenation
- learn: Why NBS keeps Br₂ at a trace | Why addition to the C=C stalls | Why the allylic C-H breaks first
- how: With only a trace of Br₂, addition to the C=C stalls. A radical chain takes the weakest C-H instead, the allylic one.
- keep: radical, resonance

## u1-nbs-practice · NBS bromination
- learn: Find every allylic H | Draw the allylic radical | Put Br at either end
- how: Each allylic H gives a radical shared by two ends. Br can land on either end, so an unsymmetric radical gives two products.
- keep: radical, resonance, symmetry

## u1-mo · π MO ladders and HOMO/LUMO
- learn: n p orbitals make n π MOs | ψk has k minus 1 nodes | Label the HOMO and LUMO
- how: Each p orbital in the chain adds one π MO. Fill two electrons per MO from the bottom; the top filled one is the HOMO.

## u1-da · Diels–Alder
- learn: The diene's HOMO meets the dienophile's LUMO | Two new σ bonds form at once | The product is a cyclohexene
- how: A diene and a dienophile join in one step, forming two new σ bonds. The result is a six-membered ring with one C=C.

## u1-dienes · Dienes
- learn: Why the diene must reach s-cis | Locked s-trans can't react | How donor groups help the diene
- how: Both ends of the diene must face the same way, s-cis, to reach the dienophile. A diene locked s-trans can't react.

## u1-dienophiles · Dienophiles
- learn: Withdrawing groups on the dienophile | How they lower its LUMO | Why a donor slows it
- how: C=O, CN or NO₂ on the dienophile pull density out of its C=C. That lowers its LUMO and speeds the reaction.

## u1-da-predict · Diels–Alder prediction
- learn: Number the ring C1 to C6 | Find the two new bonds | Find the old C2-C3, now the C=C
- how: The diene's two ends bond to the dienophile's two carbons. The diene's middle bond becomes the ring's new C=C.

## u1-da-stereo · Diels–Alder stereochemistry
- learn: Both new bonds form on one face | Cis stays cis, trans stays trans | Why endo forms faster
- how: Both new bonds form on the same face, so groups keep their cis or trans relationship. Endo forms faster, so it is the kinetic product.

## u1-da-3d · 3D products
- learn: Carry cis or trans into the ring | Draw endo or exo | Meso or racemate
- how: Draw the dienophile's groups with the same relationship on the ring. Then pick endo or exo, and check for a mirror plane.

## u1-ied · Inverse/hetero Diels–Alder
- learn: Donors raise the diene's HOMO | Withdrawers lower the dienophile's LUMO | Inverse demand closes the other gap
- how: The reaction is fastest when one partner's HOMO sits close to the other's LUMO. A C=O or C=N can be a ring partner too.

## u2-induction · Induction
- learn: Electronegative atoms pull density | The pull passes along σ bonds | It fades with distance
- how: Electronegative atoms pull charge through bonds. The closer they are and the more of them, the stronger the pull.
- keep: electronegativity, acidity

## u2-keq-pka · pKa and equilibrium
- learn: Higher pKa means a weaker acid | The equilibrium rests on the weaker acid | The pKa gap says how far
- how: Compare the pKa of the acid on each side. The equilibrium favors the side with the weaker acid, the one with the higher pKa.
- keep: acidity, electronegativity, resonance

## u2-energy · Energy diagrams and Keq
- learn: Read Keq from a pKa gap | A dead end that only costs time | A one way door that pulls it through
- how: Some steps run both ways, so products can turn back. A step that can't reverse pulls the whole sequence through.
- keep: acidity, kinetic-thermo

## u2-resonance · Resonance in benzene
- learn: Forms differ only in where electrons sit | One blend of all the forms | A steadier base makes a stronger acid
- how: Resonance forms move electrons and leave the atoms in place. In benzene the pi electrons run round the whole ring, so every C-C bond is the same.
- keep: conjugation, acidity

## u2-huckel · Hückel 4n+2 classification
- learn: Why one sp3 carbon breaks the loop | Count the pi electrons | 4n+2 aromatic, 4n antiaromatic
- how: The ring must be cyclic, flat, and have a p orbital on every atom. Then count pi electrons: 4n+2 is aromatic, 4n is antiaromatic.
- keep: conjugation, resonance

## u2-charged · Charged aromatics
- learn: When a lone pair joins the ring | An empty p orbital counts zero | An aromatic anion means a stronger acid
- how: A charged ring carbon can still have a p orbital. A lone pair there adds two pi electrons; an empty p orbital adds none.
- keep: aromaticity, acidity, resonance

## u2-annulene · Annulenes and ring size
- learn: Pi count for a ring of C=C bonds | Why flat 4n costs energy | Why cyclooctatetraene bends into a tub
- how: In a ring of alternating C=C bonds, the pi count equals the ring size. A 4n ring escapes antiaromaticity by bending out of flat.
- keep: aromaticity, conjugation

## u2-nmr · Ring-current NMR signature
- learn: Ring current deshields H outside the ring | It shields H inside | A tub has no ring current
- how: In an aromatic ring the pi electrons circle in the magnet. That moves H outside the ring downfield and H inside upfield.
- keep: aromaticity, symmetry

## u2-hetero · Heterocycles
- learn: Pyridine: the pair stays in the plane | Pyrrole: the pair joins the ring | Which pair can act as a base
- how: If the N already has a ring double bond, its lone pair stays in the plane. If not, the pair joins the ring's pi system.
- keep: aromaticity, basicity

## u2-phenol · Phenol acidity
- learn: Phenoxide's charge reaches ortho and para | A withdrawer there takes the charge | Meta feels only the inductive pull
- how: Phenoxide's negative charge spreads to the ortho and para carbons. A withdrawing group at those spots steadies it, so the phenol is more acidic.
- keep: acidity, ewg-edg, resonance

## u2-ewg-edg · Donors and withdrawers
- learn: A lone pair next to the ring donates | A pi acceptor withdraws | Halogens donate yet slow the ring
- how: Resonance and induction decide whether a group adds density to the ring or drains it. A halogen's pull wins, so it slows the ring.
- keep: resonance, electronegativity

## u2-nomen · Naming: ortho, meta, para
- learn: Ortho, meta and para positions | Common parents like phenol and toluene | When numbers take over
- how: Ortho is next door (1,2), meta has one carbon between (1,3), para is across the ring (1,4). With three or more groups, use numbers.
- keep: aromaticity, functional-groups

## u2-nomen-priority · Naming: priority and locants
- learn: Which group sets the suffix | Number for the lowest locants | When ortho, meta and para stop
- how: The highest-priority group names the parent and gets carbon 1. Number the rest to give the lowest set of locants.
- keep: functional-groups, aromaticity

## u3-arenium · Arenium (σ-complex) mechanism
- learn: Attack makes one sp3 carbon | The + is shared by three carbons | A base restores the ring
- how: The ring attacks an electrophile, giving a cation shared by resonance. A base then removes the H, and the ring is aromatic again.
- keep: aromaticity, resonance, carbocation

## u3-directing · Directing effects
- learn: Donors send the next group o/p | Withdrawers send it meta | Halogens slow the ring yet send o/p
- how: A donor steadies the cation when attack is ortho or para to it. A withdrawer makes those cations worse, so meta wins.
- keep: ewg-edg, resonance, carbocation

## u3-activation · Activation and deactivation
- learn: Lone-pair donors speed the ring most | Alkyl groups speed it a little | Halogens and withdrawers slow it
- how: The more density a group pushes into the ring, the faster it reacts. Halogens and withdrawers pull density out and slow it.
- keep: ewg-edg, resonance

## u3-two-groups · Two groups on the ring
- learn: When two groups agree | When they disagree | The faster tier decides
- how: Check where each group sends the next one. If they disagree, the group in the faster tier decides.
- keep: ewg-edg, sterics

## u3-halo · Halogenation
- learn: Cl₂ with FeCl₃, Br₂ with FeBr₃ | I₂ needs an oxidant | Directors still steer
- how: A Lewis acid makes the halogen electrophilic enough for the ring. Match the Lewis acid's halogen to the X₂.
- keep: nucleophile, ewg-edg

## u3-nitration · Nitration
- learn: HNO₃ with H₂SO₄ makes NO₂⁺ | NO₂ replaces a ring H | The next group goes meta
- how: Sulfuric acid turns nitric acid into NO₂⁺, the electrophile. The nitro group slows the ring, so the reaction stops at one.
- keep: ewg-edg, nucleophile

## u3-sulfo · Sulfonation and desulfonation
- learn: SO₃H joins the ring | Dilute acid and heat take it back off | That makes it a removable blocking group
- how: Fuming H₂SO₄ puts SO₃H on the ring. Dilute acid and heat take it back off.
- keep: ewg-edg, aromaticity

## u3-fc-alkyl · Friedel–Crafts alkylation
- learn: A 1° cation shifts first | The product alkylates again | A strong withdrawer stops it
- how: AlCl₃ pulls off the halide to make a carbocation, which can shift to a more stable one. The alkylated ring is faster, so it reacts again.
- keep: carbocation, ewg-edg

## u3-fc-acyl · Friedel–Crafts acylation
- learn: RCOCl and AlCl₃ give an aryl ketone | The acylium ion does not shift | It stops at one
- how: AlCl₃ turns the acyl chloride into an acylium ion, which can't rearrange. The ketone slows the ring, so it stops at one.
- keep: carbocation, ewg-edg, resonance

## u3-nitro-red · Nitro reduction
- learn: NO₂ becomes NH₂ | H₂ with Pd, or a metal with HCl | The ring flips from slow to fast
- how: Reduction swaps the oxygens on N for hydrogens. The meta-directing NO₂ becomes NH₂, a strong o/p activator.

## u3-c-to-ch2 · Carbonyl → CH₂ after acylation
- learn: Acylate first, then reduce | Clemmensen or Wolff-Kishner | The director flips to o/p
- how: Acylation puts on a straight chain with no shifts. Reducing its C=O to CH₂ then gives an alkyl group alkylation couldn't make.
- keep: oxidation, carbocation, ewg-edg

## u3-benzylic-ox · Benzylic oxidation
- learn: A benzylic carbon goes to COOH | The rest of the chain is cut off | No benzylic H, no reaction
- how: Hot KMnO₄ turns any alkyl chain with a benzylic H into COOH. A tert-butyl group has no benzylic H, so it survives.

## u3-sequencing · Multistep sequencing
- learn: Put the right director on first | Para needs the o/p director first | Friedel-Crafts before strong withdrawers
- how: The group already on the ring decides where the next one goes. Order the steps so each director is in place when you need it.
- keep: ewg-edg, oxidation

## u3-blocking · Blocking-group strategy
- learn: Block para with SO₃H | React at ortho | Take the blocker off
- how: Sulfonate the para spot first, so the next group must go ortho. Dilute acid then removes the SO₃H.
- keep: ewg-edg, sterics

## u3-seq-flip · Director flips
- learn: A group can change class | Direct with it, then flip it | Flip first when you need meta
- how: Oxidizing an alkyl or reducing a nitro switches a group between o/p and meta. Flip before or after, as the pattern needs.
- keep: ewg-edg, oxidation

## u3-synthesis · Synthesis routes
- learn: Count the carbons in the target | Pick the order of steps | Write each reagent and product
- how: Start from benzene and list the groups the target needs. Order the steps so each director sends the next group where it belongs.
- keep: ewg-edg, oxidation

## u3-benzylic-br · Benzylic bromination
- learn: NBS with light | The ring steadies the benzylic radical | It needs a benzylic H
- how: A benzylic C-H is weak because the ring shares the radical by resonance. NBS replaces that H with Br.
- keep: radical, resonance

## u3-birch · Birch reduction
- learn: Two para carbons gain H | The product is not aromatic | Donor and withdrawer carbons end up differently
- how: Birch reduction adds H to two carbons across the ring from each other. A donor's carbon stays on a C=C; a withdrawer's carbon gets an H.
- keep: oxidation, ewg-edg, aromaticity

## u3-hetero-eas · EAS on pyrrole and pyridine
- learn: Draw each attack's resonance forms | Pyridine's N can't help | C2 for pyrrole, C3 for pyridine
- how: Draw the cation for each attack site and check the N. Pyrrole's N shares its pair; in pyridine, C2 or C4 attack puts the + on N.
- keep: resonance, aromaticity, carbocation

## u3-gk · Gattermann–Koch formylation
- learn: CO and HCl add a CHO | Directors still steer | The CHO then sends meta
- how: CO and HCl with AlCl₃ and CuCl add a CHO to the ring. The aldehyde is a withdrawer, so the next group goes meta.
- keep: ewg-edg, nucleophile

## u4-snar · SNAr addition–elimination
- learn: An aryl halide with a withdrawer o/p | The nucleophile adds first | The halide leaves second
- how: The nucleophile adds to the carbon holding the halogen. A withdrawer ortho or para holds the negative charge until the halide leaves.
- keep: ewg-edg, resonance, leaving-group

## u4-meisenheimer · Meisenheimer complex
- learn: The anion after the nucleophile adds | Where its charge sits | Push the charge onto the nitro oxygen
- how: The charge sits ortho and para to where the nucleophile added. A nitro group there takes it onto its oxygen.
- keep: resonance, carbanion, arrows

## u4-activation · Acceptor position
- learn: Ortho and para acceptors help | Meta acceptors don't | More acceptors, faster reaction
- how: Only a group ortho or para to the halogen can take the charge by resonance. A meta group can't reach it.
- keep: resonance, ewg-edg, carbanion

## u4-lg-order · Reversed leaving-group order
- learn: The order F > Cl > Br > I | Addition is the slow step | Why fluorine speeds addition
- how: In SNAr the slow step is the nucleophile adding. Fluorine pulls hardest, so it leaves its carbon the most electron-poor.
- keep: electronegativity, leaving-group

## u4-benzyne · Benzyne elimination–addition
- learn: NaNH₂ takes the H beside the halogen | The halide leaves, giving benzyne | Why that can give two products
- how: A very strong base removes the H next to the halogen, and the halide leaves. The nucleophile then adds to either carbon of the new triple bond.
- keep: carbanion, leaving-group

## u4-isotope · Isotope-labeling proof
- learn: Label one carbon with ¹⁴C | A direct swap predicts one product | Benzyne predicts a 50:50 split
- how: Label the carbon holding Cl. A direct swap keeps NH₂ on that carbon; benzyne puts it there or next door in equal amounts.
- keep: arrows, symmetry

## u4-bz-regio · Substituted benzynes
- learn: Each H beside the halogen gives an aryne | Each aryne has two ends | Count the products
- how: Each H next to the halogen can be removed, giving its own aryne. The nucleophile can add to either end of each aryne.
- keep: carbanion, symmetry

## u4-dow · Dow phenol process
- learn: Chlorobenzene and hot NaOH give phenol | It runs through benzyne | An acceptor switches it to SNAr
- how: With no acceptor on the ring, hot strong base makes phenol through benzyne. OH ends up on the old C-Cl carbon or the one beside it.
- keep: carbanion, leaving-group

## u4-route · SNAr or benzyne
- learn: Check for an o/p acceptor | Check for a very strong base | Check for an H beside the halogen
- how: An acceptor ortho or para means SNAr. Without one, a very strong base and an H beside the halogen mean benzyne.
- keep: ewg-edg, carbanion

## u4-predict · Prediction
- learn: Find the product | Find the reagent | Find the starting ring
- how: The same three checks work in any direction: the acceptor's position, the base's strength, and the H beside the halogen.
- keep: ewg-edg, nucleophile

## u4-synthesis · SNAr routes
- learn: Pick the order to add groups | Leave the acceptor o/p to the halogen | End with the SNAr step
- how: Use directing effects to put the acceptor ortho or para to the halogen. Then the nucleophile can replace the halogen.
- keep: ewg-edg, resonance

## u4-mechanism · Full SNAr mechanism
- learn: The nucleophile adds to the C-X carbon | Push the charge onto the nitro oxygen | Bring it back and let X⁻ leave
- how: First the nucleophile adds and the charge moves onto the nitro oxygen. Then the charge comes back, the ring reforms and the halide leaves.
- keep: arrows, resonance, leaving-group

## u5-roh-rx · Alcohol → alkyl halide
- learn: SOCl₂ for chlorides, PBr₃ for bromides | Inversion at a stereocentre | Shifts when a cation forms
- how: OH leaves badly, so each reagent first turns it into a better leaving group. Then halide replaces it, by SN2 or through a cation.
- keep: leaving-group, sn2-e2, carbocation

## u5-appel · Appel reaction
- learn: CBr₄ and PPh₃ turn ROH into RBr | The strong P=O bond drives it | SN2 with inversion
- how: PPh₃ joins the alcohol's oxygen and makes it a good leaving group. Bromide displaces it by SN2, and Ph₃P=O comes off.
- keep: leaving-group, sn2-e2

## u5-tosylate · Tosylate / mesylate
- learn: A poor leaving group becomes a good one | The carbon keeps its stereo | Then SN2 with inversion
- how: Only the O-H bond breaks when the tosylate forms, so the carbon keeps its stereo. The tosylate then leaves well in SN2.
- keep: leaving-group, stereochemistry, sn2-e2

## u5-dehydration · Dehydration
- learn: H₂SO₄ and heat: E1 | Zaitsev: the more substituted alkene | POCl₃ and pyridine: E2
- how: In hot acid, water leaves to form a cation that can shift, and the more substituted alkene forms. POCl₃ and pyridine go E2 with no cation.
- keep: carbocation, leaving-group

## u5-pinacol · Pinacol rearrangement
- learn: A 1,2-diol in acid | A 1,2-shift | The product is a ketone or aldehyde
- how: The OH that leaves the better cation goes first. A group on the next carbon shifts over, and that carbon becomes a C=O.
- keep: carbocation, acid-catalysis

## u5-oxidation · Oxidation ladder
- learn: 1° alcohol: PCC gives the aldehyde, Jones the acid | 2° alcohol to ketone | 3° alcohol: no reaction
- how: Oxidation swaps a C-H on the alcohol carbon for a bond to oxygen. A 3° alcohol carbon has no H to lose, so it stays put.
- keep: oxidation, carbonyl

## u5-swern · Swern / DMP / TEMPO detail
- learn: Swern, DMP and TEMPO | Mild, chromium-free choices | Pick the reagent for the job
- how: Each one removes two H, one from O and one from C, to make a C=O. With a 1° alcohol they stop at the aldehyde.
- keep: oxidation, carbonyl

## u5-williamson · Williamson ether synthesis
- learn: Make the alkoxide with a strong base | The alkoxide does SN2 on a 1° halide | Why a 3° halide gives an alkene
- how: A base turns the alcohol into an alkoxide. The alkoxide attacks a 1° halide from behind; a crowded halide gives E2 instead.
- keep: sn2-e2, acidity, sterics

## u5-thiols · Thiols and sulfides
- learn: Thiols, R-SH | Oxidizing to sulfoxide and sulfone | Why thiols are more acidic than alcohols
- how: Sulfur is bigger than oxygen, so thiols are more acidic and better nucleophiles. Oxidation adds one O to a sulfide, then a second.
- keep: acidity, nucleophile, oxidation

## u5-protecting · Protecting groups
- learn: Silyl ethers come off with fluoride | Benzyl ethers come off with H₂ and Pd | Pick groups that come off separately
- how: Cover an OH so it survives a step, then take the cover off. Each cover comes off under its own conditions, so you can remove one and keep another.
- keep: acid-catalysis, functional-groups

## u5-alkoxymerc · Alkoxymercuration
- learn: Hg(OAc)₂ with an alcohol, then NaBH₄ | The OR goes on the more substituted carbon | No carbocation shifts
- how: Mercury bridges the C=C, and the alcohol opens it at the more substituted carbon, which holds more + charge. NaBH₄ then puts H where Hg was.
- keep: nucleophile, ewg-edg

## u5-cleavage · Ether cleavage
- learn: Hot excess HI or HBr | Which C-O bond breaks | Why excess HX gives two halides
- how: Acid protonates the ether O, then halide breaks one C-O bond. Excess HX turns the alkyl alcohol that forms into a second halide.
- keep: acid-catalysis, sn2-e2, carbocation

## u5-epoxidation · Epoxidation
- learn: mCPBA adds one O across the C=C | Syn and stereospecific | The halohydrin route with base
- how: mCPBA delivers its O to one face of the alkene, so groups keep their cis or trans relationship. A halohydrin with base also closes the ring.
- keep: stereochemistry, sn2-e2

## u5-sharpless · Sharpless epoxidation
- learn: It needs an OH next to the C=C | Only that C=C takes the O | One tartrate gives mostly one mirror image
- how: The OH binds titanium, which hands an O to the nearby C=C. The chiral tartrate makes one face react much faster.
- keep: stereochemistry, functional-groups

## u5-ep-base · Epoxide opening, basic
- learn: A strong nucleophile opens the ring | It attacks the less hindered carbon | Attack from the back gives anti
- how: The nucleophile does SN2 on the less crowded epoxide carbon. It comes in opposite the O, so the new groups end up anti.
- keep: sterics, sn2-e2, stereochemistry

## u5-ep-acid · Epoxide opening, acidic
- learn: Acid protonates the epoxide O | With a 3° carbon, the nucleophile goes there | Still attack from the back: anti
- how: Protonation makes the O a good leaving group. A 3° carbon holds the most + charge, so the nucleophile bonds there, from the back.
- keep: acid-catalysis, carbocation, stereochemistry

## u5-syn-diol · Syn-dihydroxylation
- learn: OsO₄ with NMO, or cold KMnO₄ | Both OH on the same face | A cis-diol from a ring alkene
- how: The reagent grabs both alkene carbons at once from one face. Both OH groups end up on that same face.
- keep: stereochemistry, oxidation

## u5-diol-cleave · Oxidative cleavage of diols
- learn: HIO₄ cuts a 1,2-diol | The C-C bond between the OH carbons breaks | Each OH carbon becomes a C=O
- how: Periodic acid breaks the bond between two carbons that each hold an OH. Each of those carbons becomes an aldehyde or ketone.
- keep: oxidation, carbonyl

## u5-anti-diol · Anti-dihydroxylation
- learn: mCPBA makes the epoxide | H₃O⁺ opens it from the back | The two OH end up trans
- how: First make the epoxide, then water opens it from the face opposite the O. The two OH groups finish anti, trans on a ring.
- keep: stereochemistry, acid-catalysis

## u5-synthesis · Synthesis routes
- learn: Work back from the target | Pick each reagent | Run the route forward
- how: Find the functional group in the target and ask which reaction makes it. Repeat back to the start, then check each step forward.
- keep: stereochemistry, functional-groups, carbocation

## u6-dou · Degrees of unsaturation
- learn: Count degrees from a formula | Each ring or pi bond is one | What the number rules in or out
- how: Each ring or pi bond costs the molecule two H. Compare the formula with the fully saturated one to count them.
- keep: functional-groups, aromaticity

## u6-ms · Mass spectrometry
- learn: The molecular ion gives the mass | Cl and Br isotope patterns | Breaks next to a C=O or heteroatom (α-cleavage)
- how: The molecular ion is the whole molecule minus one electron, so its m/z is the mass. Fragments and isotope peaks show its parts.
- keep: carbocation, radical

## u6-ir · IR diagnostics
- learn: C=O near 1700 cm⁻¹ | A broad O-H band | C≡N near 2250 cm⁻¹
- how: Each bond type absorbs at its own frequency. A few strong bands, like C=O and O-H, tell you which groups are there.
- keep: functional-groups, conjugation

## u6-uv · UV-Vis and conjugation
- learn: λmax and conjugation | More conjugation, longer wavelength | Woodward-Fieser estimates
- how: Each added conjugated pi bond narrows the HOMO-LUMO gap. A smaller gap absorbs light of a longer wavelength.
- keep: conjugation, resonance

## u6-cnmr · ¹³C and DEPT
- learn: Count the carbon signals | Use symmetry | DEPT: CH₃, CH₂, CH or quaternary
- how: Each set of equivalent carbons gives one signal. DEPT tells you how many H each carbon carries.
- keep: symmetry, electronegativity

## u6-hnmr · ¹H NMR
- learn: How many kinds of H | How many of each kind | Reading the integration
- how: Each set of equivalent H gives one signal. The integration says how many H are in each set.
- keep: symmetry, electronegativity

## u6-topicity · Topicity
- learn: Homotopic: the same signal | Enantiotopic: the same signal | Diastereotopic: two signals
- how: Replace one H, then the other, with D. If the two products are diastereomers, the two H give different signals.
- keep: symmetry, stereochemistry

## u6-split · Splitting, the n + 1 rule
- learn: The n + 1 rule | Count H on neighbouring carbons | Doublets, triplets and quartets
- how: A signal splits into n + 1 lines, where n is the number of H on the carbons next door.
- keep: symmetry, electronegativity

## u6-2d · 2D NMR
- learn: COSY: H coupled to H | HSQC: each H to its own carbon | HMBC: H to carbons two or three bonds away
- how: Each 2D spectrum links two signals. A cross peak shows which atoms sit close together in the molecule.
- keep: symmetry, functional-groups

## u6-shift · Chemical shift
- learn: An electronegative neighbour moves a signal left | Typical shift ranges | Read the ranges in order
- how: An atom that pulls density away leaves the H less shielded, so its signal moves downfield, to the left.
- keep: electronegativity, aromaticity

## u6-pieces · Pieces from signals
- learn: Ethyl: a triplet and a quartet | Isopropyl: a doublet and a septet | tert-Butyl: a 9H singlet
- how: Common groups give a fixed signal pattern. Spot the pattern and you have that piece of the structure.
- keep: symmetry, functional-groups

## u6-isomers · Isomers by spectrum
- learn: IR sorts the families | Signal counts narrow it down | Splitting picks the isomer
- how: Isomers share a formula but give different spectra. Use IR first, then the number of signals and their splitting.
- keep: functional-groups, symmetry

## u6-solve · Structure from formula and spectra
- learn: Degrees of unsaturation first | Groups from IR | Pieces from ¹H NMR
- how: Work from the formula out: degrees, groups, then pieces. Join the pieces using splitting, and check the shifts last.
- keep: functional-groups, symmetry

## u6-rxn-spectra · Product spectra
- learn: Compare the two formulas | Find the new IR band | Read what changed in the ¹H spectrum
- how: The formula change says what was added or lost. IR and ¹H NMR then show which group formed.
- keep: functional-groups, symmetry

## u7-mechanism · Carbonyl polarity and addition
- learn: Why the C=O carbon is electron-poor | The nucleophile adds to carbon | The alkoxide forms
- how: Oxygen pulls the C=O electrons toward itself, so a nucleophile attacks the carbon. The O⁻ that forms picks up a proton in workup.
- keep: electronegativity, nucleophile, arrows

## u7-naming · Aldehyde and ketone names
- learn: -al for an aldehyde | -one for a ketone | Oxo when the C=O is not the main group
- how: The suffix names the main group: -al ends a chain with a CHO, -one puts a C=O inside it. A lower-priority C=O is called oxo.
- keep: functional-groups, carbonyl

## u7-grignard · Grignard and organolithium addition
- learn: R-MgX and R-Li as carbon nucleophiles | Formaldehyde 1°, aldehydes 2°, ketones 3° | Why water must wait until workup
- how: The carbon bonded to Mg attacks the C=O carbon and makes a new C-C bond. Acid workup then turns the alkoxide into an alcohol.
- keep: carbonyl, nucleophile, acidity

## u7-hydride · Hydride reduction
- learn: NaBH₄ is mild | LiAlH₄ is strong | Aldehydes give 1° alcohols, ketones 2°
- how: Hydride adds H⁻ to the C=O carbon, and workup adds H⁺ to the oxygen. The C=O becomes a C-OH.
- keep: oxidation, carbonyl, nucleophile

## u7-faces · Re and Si faces
- learn: The two faces of a flat C=O | Naming them Re and Si | Which face gives which product
- how: A flat C=O can be attacked from either face. When the product carbon is a stereocentre, each face gives a different stereoisomer.
- keep: stereochemistry, carbonyl

## u7-mpv · Meerwein–Ponndorf–Verley
- learn: An aluminum alkoxide moves a hydride | Ketone to alcohol with isopropanol | Oppenauer runs it backward
- how: An aluminum alkoxide passes a hydride from one alcohol to a ketone. Each step runs both ways, so the partner in excess sets the direction.
- keep: oxidation, carbonyl

## u7-cannizzaro · Cannizzaro
- learn: An aldehyde with no α-H | One molecule oxidized, one reduced | A carboxylate and an alcohol
- how: Hydroxide adds to one aldehyde, which then hands a hydride to a second one. One becomes a carboxylate, the other an alcohol.
- keep: oxidation, carbonyl

## u7-hydration · Hydration
- learn: Water adds to C=O to give a hydrate | Withdrawing groups favor the hydrate | Why formaldehyde and chloral form hydrates
- how: Water adds to the C=O carbon, giving a carbon with two OH groups. The hydrate is favored when the C=O is very electron-poor or uncrowded.
- keep: carbonyl, ewg-edg, sterics

## u7-cyanohydrin · Cyanohydrin formation
- learn: Cyanide adds to the C=O | OH and CN on one carbon | One new carbon
- how: Cyanide attacks the C=O carbon, and the O⁻ picks up a proton. The new nitrile carbon can later become an acid or an amine.
- keep: carbonyl, nucleophile, stereochemistry

## u7-acetal · Hemiacetal and acetal
- learn: One alcohol gives a hemiacetal | A second gives an acetal | Acid catalysis at each step
- how: Acid makes the C=O easier to attack, and one alcohol adds. Water then leaves, and a second alcohol adds to give the acetal.
- keep: acid-catalysis, carbonyl, leaving-group

## u7-thioacetal · Thioacetal
- learn: A thiol adds to the C=O | Two S groups on one carbon | Raney Ni removes the sulfur
- how: Thiols add to a C=O the way alcohols do, giving a thioacetal. Raney nickel then replaces both C-S bonds with C-H.
- keep: carbonyl, acid-catalysis, oxidation

## u7-protect · Acetal protecting groups
- learn: A cyclic acetal covers the C=O | It survives base, hydride and Grignards | H₃O⁺ takes it off
- how: A diol and acid turn the C=O into a cyclic acetal. It ignores bases and nucleophiles, and aqueous acid gives the C=O back.
- keep: acid-catalysis, carbonyl

## u7-imine · Imine formation
- learn: A 1° amine adds to the C=O | The C=N imine | Why pH 4 to 5 is fastest
- how: The amine adds, then the OH is protonated and leaves as water, giving C=N. Too much acid ties up the amine; too little can't help water leave.
- keep: carbonyl, acid-catalysis, basicity

## u7-derivative-tests · Carbonyl derivative tests
- learn: Oximes from hydroxylamine | Hydrazones and 2,4-DNP | A solid that shows a C=O is there
- how: These are imines made with special amines. They form solid products, which once proved an aldehyde or ketone was present.
- keep: carbonyl, nucleophile

## u7-ald-to-acid · Aldehyde → carboxylic acid
- learn: Aldehydes oxidize easily | Tollens: the silver mirror | Ketones don't react
- how: An aldehyde still has an H on its C=O carbon, and that C-H can become C-OH. A ketone has no such H.
- keep: oxidation, carbonyl

## u7-enamine · Enamine formation
- learn: A 2° amine adds to the C=O | An H leaves from the α-carbon | The C=C-N enamine
- how: A 2° amine forms an iminium ion but has no H on N to lose. So an α-H leaves instead, giving a C=C next to the N.
- keep: acid-catalysis, carbonyl

## u7-to-ch2 · Reduction to CH₂
- learn: Clemmensen: Zn(Hg) and HCl | Wolff-Kishner: hydrazine, base, heat | Thioacetal, then Raney Ni
- how: All three turn a C=O into CH₂. Clemmensen runs in acid, Wolff-Kishner in hot base, and the thioacetal route without either.
- keep: oxidation, carbonyl

## u7-wittig · Wittig olefination
- learn: Make the ylide from a phosphonium salt | The ylide adds to the C=O | The new C=C sits where the C=O was
- how: The ylide carbon bonds to the C=O carbon, and Ph₃P=O leaves. Those two carbons become the new C=C.
- keep: carbonyl, nucleophile, carbanion

## u7-hwe · Horner–Wadsworth–Emmons
- learn: A phosphonate carbanion | It adds to an aldehyde | Mostly the E-alkene
- how: A carbanion beside a phosphonate adds to the C=O, as in a Wittig. Its ester steadies the charge, and it gives mostly the E-alkene.
- keep: carbanion, carbonyl, stereochemistry

## u7-12v14 · 1,2 vs 1,4 selectivity on enones
- learn: Hard nucleophiles add 1,2 | Soft nucleophiles add 1,4 | Which reagents are hard or soft
- how: An enone has two electron-poor carbons: the C=O carbon and the β-carbon. Grignards and LiAlH₄ add to the C=O; cuprates add to the β-carbon.
- keep: conjugation, carbonyl, nucleophile

## u7-bv · Baeyer–Villiger
- learn: A peroxyacid puts an O next to the C=O | Which group moves | 3° > 2° ≈ aryl > 1° > methyl
- how: The peroxyacid adds to the C=O, and one group moves from carbon to oxygen. The group best at holding + charge moves.
- keep: oxidation, carbocation

## u7-synthesis · Synthesis routes
- learn: Find the bond to make | Pick the reagent | Pick the starting material
- how: Find the new C-C or C=C bond in the target. Pick the reaction that makes it, then the carbonyl and partner that supply each side.
- keep: carbonyl, nucleophile, functional-groups

## u8-acidity · Carboxylic acid acidity
- learn: Carboxylic acids have pKa near 5 | Resonance spreads the carboxylate charge | Base turns the acid into a salt
- how: The carboxylate's charge is shared by two oxygens, so the acid gives up H⁺ easily. As a salt it moves into the water layer.
- keep: acidity, resonance

## u8-tetrahedral · Tetrahedral intermediate
- learn: The nucleophile adds to the acyl carbon | A tetrahedral intermediate forms | The leaving group goes
- how: The nucleophile adds and the C=O opens to O⁻. Then the C=O reforms and pushes out the best leaving group.
- keep: leaving-group, carbonyl, arrows

## u8-ladder · Reactivity ladder
- learn: Acyl chloride, anhydride, ester, amide | Down the ladder runs easily | The leaving group sets the rank
- how: The better the leaving group, the more reactive the derivative. Going down the ladder takes one step; going up needs activation.
- keep: leaving-group, resonance

## u8-naming · Acid derivative names
- learn: -oic acid | -oate for esters | -amide for amides
- how: Each derivative keeps the acid's carbon count and changes the ending. An ester names its O-alkyl group first, then the -oate part.
- keep: functional-groups, carbonyl

## u8-to-acylcl · Acid → acyl chloride
- learn: SOCl₂ or oxalyl chloride | OH becomes a good leaving group | Climb to the top of the ladder
- how: The reagent turns the acid's OH into a better leaving group. Chloride then replaces it.
- keep: leaving-group, carbonyl

## u8-acylcl-all · Acyl chloride reactions
- learn: Water gives the acid | Alcohols give esters | Amines give amides
- how: Chloride is the best leaving group on the ladder. Water, alcohols, amines and carboxylates can all replace it.
- keep: leaving-group, nucleophile

## u8-to-anhydride · Acid → anhydride
- learn: A carboxylate with an acyl chloride | Or heat a diacid to close a ring | Two acyl groups share one O
- how: A carboxylate attacks an acyl chloride, and chloride leaves. A diacid can close to a five- or six-membered ring on heating.
- keep: leaving-group, carbonyl

## u8-anhydride · Anhydride reactions
- learn: The same partners as acyl chlorides | A little slower | One acyl half is lost as the acid
- how: Anhydrides react with water, alcohols and amines as acyl chlorides do, one rung lower. The other half leaves as a carboxylic acid.
- keep: leaving-group, nucleophile

## u8-fischer · Fischer esterification
- learn: An acid plus an alcohol, with H⁺ | Every step runs both ways | Excess alcohol or removing water drives it
- how: Acid makes the C=O more electron-poor, and the alcohol adds. Water leaves; excess alcohol or removing water drives it forward.
- keep: acid-catalysis, leaving-group, carbonyl

## u8-hydrolysis · Ester hydrolysis
- learn: In acid, it runs both ways | In base, saponification | Why base makes it one way
- how: Water or hydroxide replaces the ester's OR group. In base, the new acid loses its proton at once, so the reaction can't reverse.
- keep: leaving-group, acidity

## u8-transester · Transesterification
- learn: A new alcohol swaps in | Acid or base catalysis | A big excess of the new alcohol
- how: The new alcohol adds and the old OR leaves, giving an ester with a new alkyl group. Excess of the new alcohol drives it.
- keep: leaving-group, acid-catalysis

## u8-amide-hyd · Amide hydrolysis
- learn: Why amides resist | Hot acid or hot base | An amine or ammonium salt comes out
- how: Nitrogen shares its lone pair with the C=O, so the carbon is less electron-poor. Breaking an amide takes heat and strong acid or base.
- keep: resonance, leaving-group

## u8-nitrile · Nitrile chemistry
- learn: R-X plus CN⁻ makes a nitrile | Hydrolysis to the acid | One more carbon from the SN2
- how: Cyanide does SN2 on an alkyl halide, adding one carbon. Hot acid or base then turns the C≡N into COOH.
- keep: sn2-e2, nucleophile

## u8-decarb · Decarboxylation
- learn: β-keto acids lose CO₂ | A six-membered cyclic path | An enol forms first
- how: With a C=O two carbons from the COOH, the acid passes its H through a ring of six atoms. CO₂ leaves and an enol forms, then becomes the C=O.
- keep: carbonyl, arrows

## u8-lialh4 · LiAlH₄ reductions
- learn: Acids and esters give 1° alcohols | Amides give amines | Nitriles give 1° amines
- how: LiAlH₄ keeps adding hydride until no C=O is left. Oxygen derivatives end as CH₂OH; nitrogen ones keep the N and end as amines.
- keep: oxidation, leaving-group

## u8-dibal · DIBAL-H partial reduction
- learn: One equivalent of DIBAL-H | Low temperature | Esters and nitriles stop at the aldehyde
- how: DIBAL-H adds one hydride, and the cold keeps the intermediate from falling apart. Workup then releases the aldehyde.
- keep: oxidation, carbonyl

## u8-organomet · Organometallics on derivatives
- learn: Grignards add twice to esters | The ketone in the middle reacts faster | A 3° alcohol with two matching groups
- how: The first addition kicks out OR and makes a ketone. The ketone reacts faster than the ester, so a second R adds.
- keep: carbonyl, leaving-group, nucleophile

## u8-gilman · Gilman + acyl chloride
- learn: R₂CuLi with an acyl chloride | It replaces the Cl | It stops at the ketone
- how: A cuprate swaps the chloride for R. It reacts too slowly with ketones to add again, so the ketone survives.
- keep: leaving-group, nucleophile

## u8-synthesis · Synthesis routes
- learn: Count the carbons | Climb the ladder once | Walk down to the target
- how: Make the most reactive derivative once, often the acyl chloride. From there each lower derivative is one step down.
- keep: leaving-group, functional-groups

## u8-hvz · Hell–Volhard–Zelinsky
- learn: Br₂ with PBr₃ | Br goes on the α-carbon | The enol does the attacking
- how: PBr₃ makes the acyl bromide, which forms an enol far more easily than the acid. The enol takes Br at the α-carbon.
- keep: acidity, sn2-e2

## u8-steglich · Steglich esterification
- learn: DCC activates the acid | DMAP passes the acyl group on | An ester without strong acid
- how: DCC turns the acid's OH into a good leaving group. DMAP and the alcohol then finish the ester under mild conditions.
- keep: leaving-group, nucleophile

## u8-carboxylate-alk · Carboxylate alkylation
- learn: The carboxylate is the nucleophile | SN2 on a 1° halide | An ester forms
- how: The carboxylate oxygen attacks the halide's carbon from behind. Crowded halides react too slowly, so use methyl or 1°.
- keep: sn2-e2, sterics

## u8-diazomethane · Diazomethane methylation
- learn: CH₂N₂ makes methyl esters | N₂ leaves | Dangerous to handle
- how: The acid gives its proton to diazomethane. The carboxylate then attacks the CH₃, and N₂ gas leaves.
- keep: acidity, leaving-group

## u8-kolbe-e · Kolbe electrolysis
- learn: Electrolysis of a carboxylate | CO₂ leaves | Two R radicals join
- how: At the electrode each carboxylate loses an electron, then CO₂. The R radicals pair up to make R-R.
- keep: radical, oxidation

## u8-hunsdiecker · Hunsdiecker
- learn: A silver carboxylate with Br₂ | CO₂ leaves | R-Br with one carbon fewer
- how: The carboxyl carbon leaves as CO₂, and Br takes its place on R. The chain ends one carbon shorter.
- keep: radical, oxidation

## u8-nabh4 · NaBH₄ on derivatives
- learn: NaBH₄ reduces aldehydes and ketones | Esters and acids are left alone | Choose it to reduce just one group
- how: NaBH₄ is a mild hydride source. It reduces aldehydes and ketones and is too weak for esters, acids and amides.
- keep: oxidation, leaving-group

## u8-weinreb · Weinreb amide
- learn: One Grignard adds | A chelate holds the intermediate | Workup gives the ketone
- how: After one addition, the metal is held by both oxygens, so the intermediate can't collapse. Workup then releases the ketone.
- keep: carbonyl, nucleophile, leaving-group

## u9-tautomer · Keto–enol tautomerism
- learn: Keto and enol forms | Acid- and base-catalysed steps | Why the keto form usually wins
- how: An α-H moves to the oxygen and the C=O becomes a C=C. Acid or base speeds it in both directions.
- keep: acidity, acid-catalysis, resonance

## u9-pka · α-proton pKa hierarchy
- learn: The pKa of an α-H | Ketones, esters and 1,3-dicarbonyls | Pick a base strong enough
- how: An α-H is acidic because the enolate's charge is shared with the oxygen. Two C=O groups share it better, so the pKa drops further.
- keep: acidity, resonance, carbonyl

## u9-enolate-res · Enolate resonance and geometry
- learn: Charge on carbon or oxygen | An ambident nucleophile | C-alkylation or O-alkylation
- how: The enolate's charge is shared by the α-carbon and the oxygen. Either can attack; with alkyl halides the carbon usually does.
- keep: resonance, nucleophile, carbanion

## u9-kvt-enolate · Kinetic vs thermodynamic enolate
- learn: LDA, cold: the kinetic enolate | NaOEt, warm: the thermodynamic one | The less or the more substituted side
- how: Bulky LDA in the cold takes the more exposed α-H fastest. A weaker base, warm, lets the enolates swap until the more substituted one wins.
- keep: kinetic-thermo, sterics, acidity

## u9-halo-acid · α-Halogenation, acid
- learn: In acid, through the enol | One halogen goes on | The halogen slows the next enol
- how: Acid forms the enol, which takes one X from X₂. The halogen pulls density from the next enol, so the reaction stops at one.
- keep: acid-catalysis, electronegativity

## u9-halo-base · α-Halogenation, base
- learn: In base, through the enolate | Each halogen makes the next H more acidic | It runs to every α-H
- how: Each halogen pulls density away and makes the next α-H more acidic. So each one comes off faster, and all of them get replaced.
- keep: acidity, electronegativity

## u9-haloform · Haloform reaction
- learn: Three halogens on the CH₃ | CX₃⁻ leaves | Iodoform's yellow solid
- how: Base replaces all three H on the CH₃ with halogen. Hydroxide then adds to the C=O, and CX₃⁻ leaves.
- keep: acidity, leaving-group

## u9-alkylation · Enolate alkylation
- learn: Make the enolate with LDA first | Add a methyl or 1° halide | Which side gets the new group
- how: Turn all the ketone into its enolate first. The α-carbon then does SN2 on a methyl or 1° halide.
- keep: sn2-e2, kinetic-thermo, acidity

## u9-stork · Stork enamine alkylation
- learn: Make the enamine | The enamine carbon attacks R-X | Water and acid give back the C=O
- how: An enamine is a neutral relative of an enolate, nucleophilic at the α-carbon. It alkylates, then water and acid restore the ketone.
- keep: nucleophile, resonance, sn2-e2

## u9-mannich · Mannich reaction
- learn: An amine and formaldehyde make an iminium | An enol attacks the iminium | A β-amino carbonyl forms
- how: The amine and aldehyde form an iminium ion. An enol adds to it, leaving the N two carbons from the C=O.
- keep: acid-catalysis, nucleophile

## u9-malonic · Malonic ester synthesis
- learn: Alkylate the central carbon | Lose one CO₂ | A substituted acetic acid
- how: The H between two C=O groups is easy to remove, so that carbon can be alkylated. Hydrolysis and heat then remove one COOH.
- keep: acidity, sn2-e2

## u9-acetoacetic · Acetoacetic ester synthesis
- learn: Alkylate the central carbon | Lose CO₂ | A methyl ketone
- how: The same steps as malonic ester, starting from a β-keto ester. After losing CO₂, a methyl ketone carrying the new group is left.
- keep: acidity, sn2-e2

## u9-aldol · Aldol addition
- learn: An enolate adds to a C=O | The β-hydroxy carbonyl | Retro-aldol runs it backward
- how: One carbonyl's enolate attacks another molecule's C=O carbon. The product has an OH on the carbon β to the C=O.
- keep: acidity, carbonyl, nucleophile

## u9-aldol-cond · Aldol condensation
- learn: The aldol product loses water | E1cb through the enolate | The new C=C is conjugated with the C=O
- how: With heat, base removes an α-H again and the β-OH leaves. The new C=C is conjugated with the C=O, which drives the reaction.
- keep: conjugation, leaving-group, acidity

## u9-knoevenagel · Knoevenagel
- learn: A donor with two C=O or CN groups | A weak amine base is enough | Condensation with an aldehyde
- how: A carbon between two withdrawing groups is acidic enough for a mild amine base. Its anion adds to an aldehyde, then water leaves.
- keep: acidity, conjugation

## u9-crossed · Crossed aldol
- learn: Why two enolizable partners give a mess | Use a partner with no α-H | Or preform one enolate with LDA
- how: Two partners that both have α-H give four products. Use an acceptor with no α-H, or make one enolate fully before adding the other.
- keep: acidity, carbonyl

## u9-directed · Directed aldol at low temperature
- learn: LDA at -78 °C makes all the enolate | Then add the acceptor | One cross product
- how: All of the donor becomes its enolate before the acceptor goes in. The acceptor never meets base, so it can't turn into a donor.
- keep: kinetic-thermo, acidity, sterics

## u9-intra · Intramolecular aldol
- learn: Two carbonyls in one molecule | Five- and six-membered rings win | Which α-carbon attacks which C=O
- how: The enolate attacks a C=O in the same molecule, closing a ring. Rings of five or six atoms form best.
- keep: acidity, carbonyl

## u9-claisen · Claisen condensation
- learn: An ester enolate adds to another ester | A β-keto ester | A full equivalent of base
- how: The ester enolate adds, and an alkoxide leaves, giving a β-keto ester. Base removes its acidic middle H, which pulls the equilibrium over.
- keep: acidity, leaving-group

## u9-reformatsky · Reformatsky
- learn: Zinc and an α-bromo ester | It adds to aldehydes and ketones | A β-hydroxy ester
- how: Zinc inserts into the C-Br bond, giving a mild enolate. It adds to a ketone or aldehyde and leaves esters alone.
- keep: carbonyl, nucleophile

## u9-dieckmann · Dieckmann
- learn: An intramolecular Claisen | A cyclic β-keto ester | Five- and six-membered rings
- how: One ester's enolate attacks the other ester in the same molecule. A 1,6-diester gives a five-membered ring; a 1,7-diester gives six.
- keep: acidity, leaving-group

## u9-crossed-claisen · Crossed Claisen
- learn: One ester has no α-H | It can only be the acceptor | One main product
- how: An ester with no α-H can't form an enolate, so it can only accept. The other partner supplies the enolate.
- keep: acidity, leaving-group

## u9-feasible · Enolate feasibility
- learn: Count the α-H | Compare the base with the α-H pKa | Decide if the enolate forms
- how: First check that there is an α-H. Then compare pKa values to see how much enolate the base can make.
- keep: acidity, carbonyl

## u9-michael · Michael addition
- learn: A stabilized enolate as nucleophile | Adding to the β-carbon of an enone | A 1,5-dicarbonyl product
- how: Resonance with the C=O makes an enone's β-carbon electron-poor. A soft nucleophile, like a malonate enolate, adds there.
- keep: conjugation, acidity, nucleophile

## u9-cuprate · Conjugate organocuprate
- learn: R₂CuLi adds to an enone | The new group goes on the β-carbon | The C=O survives
- how: A cuprate delivers its R group to the β-carbon of an enone, and the C=O is still there after workup. A Grignard adds to the C=O instead.
- keep: conjugation, nucleophile, carbonyl

## u9-robinson · Robinson annulation
- learn: A Michael addition first | Then an aldol in the same molecule | A new six-membered ring enone
- how: A Michael addition joins the ketone to the enone. An aldol condensation in the same molecule then closes a cyclohexenone.
- keep: conjugation, acidity

## u9-retro · Retrosynthetic C–C disconnection
- learn: Spot the aldol, Claisen or Michael pattern | Cut the bond it made | Name the two starting pieces
- how: Each reaction leaves a pattern: a β-hydroxy carbonyl or enone, a β-keto ester, or a 1,5-dicarbonyl. Cut at that bond.
- keep: functional-groups, acidity

## u10-basicity · Basicity vs nucleophilicity
- learn: Alkyl amines are the strongest bases | Aryl amines are weaker | Amides are barely basic
- how: A free lone pair on N makes a strong base. Resonance into a ring or a C=O spreads the pair out, so basicity drops.
- keep: basicity, resonance, nucleophile

## u10-direct-alk · Direct alkylation of ammonia
- learn: NH₃ does SN2 on an alkyl halide | The amine formed reacts again | Why you get a mixture
- how: Each amine formed is still a nucleophile, often a better one. It keeps reacting with the halide, giving 2°, 3° and 4° products.
- keep: nucleophile, sn2-e2

## u10-hofmann-e · Hofmann elimination
- learn: Methylate the N to N⁺Me₃ | E2 with a bulky leaving group | The less substituted alkene
- how: Excess CH₃I turns the amine into a good leaving group. E2 then takes the most open β-H, so the less substituted alkene forms.
- keep: sn2-e2, sterics, leaving-group

## u10-cope · Cope elimination
- learn: Oxidize the amine to an amine oxide | Heat it to eliminate | A syn elimination in one step
- how: The amine oxide's O⁻ reaches over and takes a β-H from the same side. The C=C forms and a hydroxylamine leaves.
- keep: stereochemistry, basicity

## u10-red-amination · Reductive amination
- learn: Amine plus C=O gives an iminium | NaBH₃CN reduces the iminium | The C=O is left alone
- how: The amine and carbonyl form an imine or iminium ion. NaBH₃CN reduces C=N faster than C=O, so the new C-N bond ends up in an amine.
- keep: oxidation, carbonyl, acid-catalysis

## u10-amide-red · Amide reduction
- learn: C=O becomes CH₂ | N keeps its groups | A 1°, 2° or 3° amine
- how: LiAlH₄ removes the C=O oxygen and leaves CH₂ next to N. Whatever groups the amide N had, the amine keeps.
- keep: oxidation, carbonyl

## u10-nitrile-red · Nitrile reduction
- learn: LiAlH₄ or H₂ reduces the C≡N | The product is R-CH₂NH₂ | A 1° amine
- how: Reduction turns C≡N into CH₂NH₂ with no new carbon. The nitrile's carbon came from cyanide, one more than the halide had.
- keep: oxidation, sn2-e2

## u10-gabriel · Gabriel synthesis
- learn: Phthalimide's N-H is acidic | Its anion does SN2 on R-X | Only a 1° amine
- how: The phthalimide N takes one alkyl group and then can't react again. Hydrazine releases the pure 1° amine.
- keep: acidity, sn2-e2

## u10-azide · Azide route
- learn: Azide does SN2 on R-X | Reduce with LiAlH₄ or H₂ | A clean 1° amine
- how: Azide replaces the halide by SN2. The alkyl azide is a poor nucleophile, so it stops at one, and reduction gives the 1° amine.
- keep: sn2-e2, oxidation

## u10-hofmann-r · Hofmann rearrangement
- learn: An amide with Br₂ and NaOH | R moves from C to N | The amine has one carbon fewer
- how: The R group on the C=O moves to N as an isocyanate forms. Water then removes the C=O carbon as CO₂, so the amine has one carbon fewer.
- keep: carbonyl, leaving-group

## u10-curtius · Curtius rearrangement
- learn: Make the acyl azide | Heat drives off N₂ | R moves from C to N
- how: Heat drives off N₂ and the R group moves from the C=O carbon to N, giving an isocyanate. Water turns that into the amine and CO₂.
- keep: carbonyl, leaving-group

## u10-nitro-red · Nitro reduction
- learn: Reduce NO₂ to NH₂ | The NH₂ sits where the NO₂ was | The director flips
- how: Reduction swaps the oxygens on N for hydrogens and leaves N where it was. The meta-directing NO₂ becomes NH₂, a strong o/p activator.
- keep: oxidation, ewg-edg

## u10-acyl-protect · Amine acylation as protection
- learn: Ac₂O turns NH₂ into an amide | The ring stays o/p directed, only milder | Hydrolysis takes it off
- how: Aniline's ring is so activated it reacts many times. As the amide, the N lone pair is shared with the C=O, so the ring reacts once.
- keep: ewg-edg, resonance, sterics

## u10-diazonium · Diazonium formation
- learn: NaNO₂ and HCl make HNO₂ | An aryl amine gives Ar-N₂⁺ | Keep it at 0 to 5 °C
- how: Nitrous acid turns an aryl NH₂ into a diazonium group. The salt falls apart when warm, so keep it cold.
- keep: leaving-group, acid-catalysis

## u10-diazo-sub · Diazonium substitution
- learn: CuCl, CuBr, CuCN: the Sandmeyer | KI for iodide, water and heat for phenol | H₃PO₂ to remove it
- how: N₂ is an excellent leaving group. Each reagent supplies the group that takes its place on the ring.
- keep: leaving-group, ewg-edg

## u10-azo · Azo coupling
- learn: Ar-N₂⁺ as a weak electrophile | It needs a strongly activated ring | Attack mostly para
- how: Only rings with strong donors, like phenols and anilines, are rich enough to attack a diazonium ion. The N=N then links the two rings.
- keep: ewg-edg, nucleophile, conjugation

## u10-diazo-route · NH₂ as a temporary director
- learn: Put NH₂ on to steer | Diazotise the NH₂ | Remove it with H₃PO₂
- how: NH₂ is a strong o/p director, so it can place a group. Then turn it into N₂⁺ and replace it with H.
- keep: ewg-edg, leaving-group

## u10-retro · Amine synthesis routes
- learn: Count the carbons | Check the amine class | Pick the route
- how: Compare the amine's carbons with the start. Each route adds, keeps or removes a carbon, and some make only 1° amines.
- keep: functional-groups, nucleophile

## u11-acidity · Phenol acidity
- learn: Phenol's pKa is about 10 | Phenoxide's charge spreads into the ring | Withdrawing groups make it more acidic
- how: Phenoxide shares its charge with the ring's ortho and para carbons. That makes phenol far more acidic than an alcohol.
- keep: acidity, resonance, ewg-edg

## u11-phenoxide · Phenoxide as nucleophile
- learn: NaOH is enough to make phenoxide | Phenoxide does SN2 | Aryl ethers
- how: Phenol is acidic enough for NaOH, and the phenoxide O is a good nucleophile. It does SN2 on an alkyl halide to make an aryl ether.
- keep: acidity, nucleophile, sn2-e2

## u12-da · Diels–Alder [4+2]
- learn: A diene and an alkene close a six-membered ring | Cis groups on the alkene stay cis | The endo product forms
- how: The diene's C1 and C4 each bond one alkene carbon, and one C=C stays in the ring. The alkene adds from one face, so cis groups stay cis.
- keep: conjugation, stereochemistry, ewg-edg

## u12-22 · [2+2] cycloaddition
- learn: Count the pi pairs | Two alkenes join into a cyclobutane with light | Why heat alone does not do it
- how: Count the pi pairs. An even count joins on one face, suprafacially, only with light. With heat it would need an antarafacial path.
- keep: conjugation, stereochemistry

## u12-electro · Electrocyclic reactions
- learn: Count the pi pairs in the open chain | Conrotatory or disrotatory | Read cis or trans from how the ends turn
- how: With heat, an odd number of pi pairs turns disrotatory and an even number conrotatory. Light reverses the rule.
- keep: conjugation, stereochemistry

## u12-cope · Cope rearrangement
- learn: Spot a 1,5-diene | Break C3-C4 and join C1 to C6 | Move both pi bonds
- how: Number the 1,5-diene C1 to C6. The C3-C4 sigma bond breaks, a new C1-C6 bond forms, and the pi bonds shift to C2=C3 and C4=C5.
- keep: conjugation, arrows

## u12-claisen · Claisen rearrangement
- learn: A Cope with O at position 3 | The O ends in a C=O | An allyl phenyl ether gives a phenol
- how: The O-C4 bond breaks and C1 bonds C6, so the O ends in a C=O. On a benzene ring, an H shift then restores the aromatic phenol.
- keep: conjugation, carbonyl, aromaticity

## u12-15h · [1,5]-hydride shifts
- learn: The H moves to atom 5 of the chain | Count two C=C and the C-H pair | Why heat moves the H across one face
- how: Count the C=C pairs plus the C-H sigma pair. With heat, an odd count moves the H across one face; an even count needs opposite faces.
- keep: conjugation, stereochemistry

## u13-hemiacetal · Hemiacetal
- learn: Glucose's C5 OH adds to its own C=O | A six-membered ring forms | C1 becomes a new stereocentre
- how: An OH on the same chain adds to the aldehyde carbon, giving a cyclic hemiacetal. C1 is now a stereocentre, the anomeric carbon.
- keep: carbonyl, stereochemistry

## u13-mutarotation · Mutarotation
- learn: α and β anomers | It closes the other way | An equilibrium mix
- how: The hemiacetal ring can open back to the aldehyde. When it closes again, the OH at C1 can end up on either face.
- keep: stereochemistry, carbonyl

## u13-glycoside · Glycosides
- learn: C1's OH becomes OR | A full acetal | Both anomers, mostly alpha
- how: With an alcohol and acid, the anomeric OH is swapped for OR. Both anomers form. Each is an acetal, so its ring then stays shut.
- keep: acid-catalysis, stereochemistry

## u13-reduction · Reduction to alditols
- learn: NaBH₄ reduces the open chain | CHO becomes CH₂OH | An alditol
- how: Only the open chain has a C=O to reduce. As it is used up, more ring opens, until the whole sample is the alditol.
- keep: oxidation, carbonyl

## u13-oxidation · Oxidation and reducing sugars
- learn: Aldonic acids from the CHO | Aldaric acids from both ends | Reducing sugars
- how: A sugar that can open has a free CHO to oxidize. A glycoside is locked shut, so it is not a reducing sugar.
- keep: oxidation, carbonyl

## u13-fischer · Fischer projections and D/L
- learn: Side bonds point toward you | R or S at each cross | D or L from the bottom stereocentre
- how: Each cross is a stereocentre with its side bonds toward you. OH on the right at the stereocentre farthest from C=O makes a D sugar.
- keep: stereochemistry, carbonyl

## u13-anomers · Anomers
- learn: Find the anomeric carbon | Read a Haworth projection | Alpha or beta at C1
- how: The old C=O carbon is the new stereocentre. In a D sugar, beta puts the C1 OH on the same face as CH₂OH, alpha on the other.
- keep: stereochemistry, carbonyl

## u13-protect · Protecting groups
- learn: CH₃I and Ag₂O make methyl ethers | Ac₂O and pyridine make acetates | C1's OH reacts too
- how: Every OH on the sugar is capped the same way, the anomeric OH included. Methylating C1 makes an acetal that stays shut.
- keep: nucleophile, functional-groups

## u13-tests · Reducing-sugar tests
- learn: Tollens' and Benedict's reagents | Why fructose tests positive | Which disaccharides reduce
- how: A sugar that can open to a CHO reduces Ag⁺ or Cu²⁺. A sugar with no hemiacetal carbon cannot open, so it tests negative.
- keep: oxidation, carbonyl

## u13-periodic · Periodic acid cleavage
- learn: Which C-C bonds periodic acid cuts | Formic acid, formaldehyde and CO₂ | Ring size from formic acid
- how: HIO₄ cuts a C-C bond when both of its carbons carry an OH or a C=O. Each cut gives each carbon one more bond to O.
- keep: oxidation, carbonyl

## u13-kiliani · Kiliani–Fischer synthesis
- learn: HCN adds to the CHO | The chain grows by one carbon | Two C2 epimers form
- how: The CHO carbon becomes a new stereocentre carrying a new CHO. It forms both ways, so one aldose gives two.
- keep: carbonyl, stereochemistry

## u13-wohl · Wohl degradation
- learn: The aldose loses C1 | C2 becomes the new CHO | C2 epimers give one product
- how: The CHO becomes a nitrile, then base removes HCN. C2 loses its stereocentre, and the chain is one carbon shorter.
- keep: carbonyl, stereochemistry

## u13-osazone · Osazone formation
- learn: C1 and C2 become C=N-NHPh | C2 epimers give one osazone | A ketose can match an aldose
- how: Phenylhydrazine reacts at C1 and C2. Only C3 onward keeps its stereocentres, so sugars that match there give one osazone.
- keep: carbonyl, stereochemistry

## u14-orthogonal · Protecting-group orthogonality
- learn: Boc comes off with TFA | Cbz comes off with H₂ and Pd | Fmoc comes off with piperidine
- how: Each group covers an N-H and comes off under its own conditions. So you can remove one while the others stay on.
- keep: acid-catalysis, basicity
