/**
 * Units 2 and 3 in the Unit 1 lesson shape: a read-along explainer, a
 * walk-through and a video slot for each lesson (round 2, 29 Oct 2026). Unit 1
 * has all three (content/u1/lessonPath.ts, lessonExplainers.ts); Units 2 and 3
 * had only the priming preview. The prerequisite link table is lessonLinks.ts
 * beside this file.
 *
 * NO NEW CHEMISTRY LIVES HERE, as in Unit 1. Every walk-through step names a
 * pool entry (`source`) and copies words from its explanation (`quote`);
 * test/u23LessonPath.test.ts fails a quote the source does not contain and a
 * source that comes from a LATER lesson. Explainer cards restate the lesson's
 * own pool explanations in the order a tutor would say them; a drawing is only
 * ever a pointer (`{ beat }`) to a question the lesson already draws, never a
 * typed structure, so every structure on a card is RDKit-derived. Context comes
 * first: card one says why the lesson is there. No arithmetic beyond what a
 * pool entry already shows, no calculator, no trivia. Drafts until the owner
 * signs them off.
 */
import type { Explainer } from "../u1/lessonExplainers";
import type { VideoSlot, WalkStep } from "../u1/lessonPath";

export const U23_EXPLAINERS: Readonly<Record<string, Explainer>> = {
  "u2-induction": {
    minutes: 2,
    uses: ["u0:resonance", "u0:orbitals"],
    cards: [
      { heading: "Why this comes first", body: "Almost every acid-base or ring question in the next two units comes down to how steady a charge is. You already steady charges with resonance. Induction is the other way. It travels through sigma bonds, so it needs no pi bonds at all." },
      { heading: "A pull along sigma bonds", body: "A more electronegative atom holds the shared pair closer, so the bond is polar. Induction is that pull passed along a chain of sigma bonds.", draw: [{ beat: "u2t-ind-meet-bond" }] },
      { heading: "It fades with distance", body: "Each bond the pull has to pass through weakens it. So a Cl right beside the acid group makes a stronger acid than one three carbons away. From three carbons out, the acid is close to plain acetic acid.", draw: [{ beat: "u2t-ind-distance" }] },
      { heading: "It adds with number", body: "At the same distance, each extra electronegative atom adds its own pull to the total. When position and count are the same, the atom itself decides. F pulls hardest because it is the most electronegative of the halogens.", draw: [{ beat: "u2t-ind-count" }] },
      { heading: "Two ways you already knew", body: "Resonance steadies phenoxide because its charge reaches the ring. More s character steadies an sp carbon's anion because the pair sits nearer the nucleus. Induction is the third way, and it needs neither.", draw: [{ beat: "u2t-ind-recall-res" }] },
      { heading: "Take this with you", body: "A near atom pulls harder than a far one, and three pull harder than one. A more electronegative atom pulls harder still. Whatever its size, the pull steadies a negative charge, so it makes an acid stronger and a base weaker." },
    ],
  },
  "u2-keq-pka": {
    minutes: 2,
    uses: ["u2:induction"],
    cards: [
      { heading: "Why this matters", body: "Induction told you which acid is stronger. Later reactions need more than that. When an acid meets a base, you have to say whether the proton moves and how far. Two pKa values answer both." },
      { heading: "Higher pKa, weaker acid", body: "A higher pKa means a weaker acid, and a weaker acid holds its proton more tightly, so that is the side where an equilibrium rests.", draw: [{ beat: "u2t-keq-meet-weaker" }] },
      { heading: "Rest on the weaker acid", body: "The proton ends up on whichever side holds it more tightly, and the weaker acid is the one that holds tighter. So look at the acid that would be formed. If it is the weaker one, the products win.", draw: [{ beat: "u2t-keq-ethoxide-phenol" }] },
      { heading: "How far it rests", body: "Keq is products over reactants. It is ten to the power of the gap between the two pKa values, so each unit of gap is a zero. A gap of 6 is a Keq near a million, read by eye.", draw: [{ beat: "u2t-keq-size-phenol" }] },
      { heading: "A small Keq still counts", body: "A Keq far below one does not mean nothing forms. A ketone with ethoxide leaves a tiny, steady amount of enolate. Enolate chemistry runs on that small amount, so a small Keq is not the same as no reaction.", draw: [{ beat: "u2t-keq-estimate-enolate" }] },
      { heading: "Take this with you", body: "Find both acids and compare their pKa values. The equilibrium rests on the weaker acid because that is where the proton is held more tightly. The size of the gap, counted in tens, says how far." },
    ],
  },
  "u2-energy": {
    minutes: 3,
    uses: ["u2:keq-pka"],
    cards: [
      { heading: "Why a map of energy", body: "From here on, most questions are a choice between paths. An energy diagram is the map. It says which steps can run backwards, where a reaction can get stuck, and which product you collect." },
      { heading: "Reading the diagram", body: "A flat stretch is a species that sits there, and a hump is the transition state between two of them. The hump's height is the barrier. A taller hump is a bigger barrier, so that step runs slower. The gap between two wells sets Keq.", energy: "one-way" },
      { heading: "The window", body: "Keq from 10 to the minus 7 to 10 to the 7 runs both ways. A pKa gap says the same thing. Acetic acid (pKa 5) with hydroxide makes water (15.7), so Keq is 10 to the 10.7, a one way door. Ethanol (16) with hydroxide runs both ways.", energy: "one-way" },
      { heading: "Dead ends, then a door", body: "A reversible step can lead to a dead end. Because that step runs both ways, the reaction comes back out and tries again. An irreversible step cannot be undone, so once it is taken the reaction follows that path down the graph.", energy: "dead-end" },
      { heading: "Two products", body: "In the cold, steps cannot be undone, so the lower hump wins (kinetic). Warm, they can, so the deeper well wins (thermodynamic). HBr on butadiene gives 1,2 cold and 1,4 warm. A ketone with LDA gives the less substituted enolate, and with ethoxide the more substituted one.", energy: "control" },
      { heading: "Try it yourself", body: "Pick a real reaction, work out Keq and type the exponent. Then slide a step out of the window and watch it stop running both ways. Walk a path after that, and flip butadiene between cold and warm.", lab: true },
    ],
  },
  "u2-resonance": {
    minutes: 2,
    uses: ["u0:resonance", "u1:allylic", "u2:keq-pka"],
    cards: [
      { heading: "Why a ring needs this", body: "Unit 1 spread a charge over a chain. Here the same idea goes round a loop. It is the reason benzene is stable, and the reason a conjugate base can be so steady that an acid gives up its proton." },
      { heading: "One blend of the drawings", body: "Resonance forms differ only in where the pi electrons are drawn. The real molecule is one blend, so all six benzene C-C bonds are equal.", draw: [{ beat: "u2t-res-meet-lengths" }] },
      { heading: "Charge runs round the loop", body: "A charge next to a double bond spreads. In a ring of five p orbitals it runs all the way round, so all five carbons share it equally.", draw: [{ beat: "u2t-res-meet-cp" }] },
      { heading: "Steadier base, stronger acid", body: "Acidity follows the conjugate base. The cyclopentadienyl anion spreads its charge over five carbons by resonance, while the cyclopentyl anion keeps it on one. That is why cyclopentadiene gives up a proton so much more easily than cyclopentane.", draw: [{ beat: "u2t-res-cp-acid" }] },
      { heading: "Take this with you", body: "A charge spreads over every atom that a loop or chain of p orbitals can reach. Spread over five carbons instead of one, as in the cyclopentadienyl anion, it leaves a steadier base and a stronger acid." },
    ],
  },
  "u2-huckel": {
    minutes: 3,
    uses: ["u2:ring-resonance", "u0:orbitals"],
    cards: [
      { heading: "Why we sort rings", body: "Resonance round a ring is not always a gain. A flat ring that shares its electrons can be unusually stable or unusually unstable. The four tests tell you which, before you predict any reaction." },
      { heading: "Four tests, in order", body: "Cyclic, a p orbital on every ring atom, planar, then 4n + 2 pi electrons. One sp3 carbon breaks the loop, so the ring is nonaromatic and the count is never asked.", draw: [{ beat: "u2-huckel-meet-gate" }] },
      { heading: "Count what each carbon gives", body: "Benzene has 6 pi electrons, which fits 4n + 2 with n = 1. Each carbon gives one electron from its p orbital.", draw: [{ beat: "u2-huckel-meet-count" }] },
      { heading: "4n is the bad news", body: "A flat ring that passes the gate with 4n pi electrons is antiaromatic. It ends up worse off than an open chain. When you solve 4n + 2 and n is not a whole number, the count has failed.", draw: [{ beat: "u2-huckel-cbd" }] },
      { heading: "Take this with you", body: "Gate first, then count, because a ring that fails the gate is nonaromatic whatever its count. Once it passes, 4n + 2 is aromatic and 4n in a flat ring is antiaromatic." },
    ],
  },
  "u2-charged": {
    minutes: 2,
    uses: ["u2:huckel", "u2:keq-pka"],
    cards: [
      { heading: "Why charge changes the count", body: "A ring does not have to be neutral to be aromatic. A lone pair or an empty p orbital can complete the loop, which explains some acid and leaving group results that look strange at first." },
      { heading: "A lone pair joins the ring", body: "Remove H+ from cyclopentadiene's CH2 and that carbon keeps a lone pair in a p orbital. 4 from the C=C bonds plus 2 is 6, so the anion is aromatic.", draw: [{ beat: "u2-chg-cp-anion" }] },
      { heading: "An empty orbital counts zero", body: "An empty p orbital counts 0 electrons but keeps the ring of p orbitals unbroken. Tropylium has 6 pi electrons over seven p orbitals, so it is aromatic.", draw: [{ beat: "u2-chg-tropylium" }] },
      { heading: "Judge the base or the cation", body: "To compare two acids, compare their conjugate bases. The more stable the base, the stronger the acid. Only cyclopentadiene gives an aromatic anion, so it is the one that gives up its proton most easily.", draw: [{ beat: "u2-chg-acid-pick" }] },
      { heading: "Take this with you", body: "Count a lone pair as 2 and an empty p orbital as 0, then run the same four tests. Ring class ranks stability. Aromatic comes first. A flat 4n loop is worse than no ring effect at all, so antiaromatic comes last, below nonaromatic." },
    ],
  },
  "u2-annulene": {
    minutes: 2,
    uses: ["u2:huckel", "u2:charged-rings"],
    cards: [
      { heading: "Why ring size matters", body: "Counting alone is not enough, because the p orbitals only overlap all the way round when the ring lies flat, and big or small rings do not always manage it. This lesson is where the planarity test starts to matter." },
      { heading: "Pi count equals ring size", body: "An annulene alternates C=C all the way round, so its pi count is its ring size. [18]Annulene has 18, which gives n = 4.", draw: [{ beat: "u2-ann-meet-size" }] },
      { heading: "A 4n ring bends away", body: "Flat, COT would be antiaromatic, and that costs energy. So it folds into a tub, and its C=C bonds then act like separate alkenes.", draw: [{ beat: "u2-ann-cot" }] },
      { heading: "Cannot lie flat", body: "[10]Annulene has the right count but cannot lie flat because of its inner H atoms, so it is nonaromatic.", draw: [{ beat: "u2-ann-10" }] },
      { heading: "Take this with you", body: "Antiaromatic needs a 4n count and a flat ring. Being antiaromatic costs energy, so a ring that can bend out of it will, and it ends up nonaromatic." },
    ],
  },
  "u2-hetero": {
    minutes: 2,
    uses: ["u2:huckel", "u2:charged-rings"],
    cards: [
      { heading: "Why heteroatoms matter", body: "Rings with N, O or S in them turn up in drugs, in the bases of DNA and in common reagents. A ring atom's lone pair either joins the ring or stays out. Where it goes decides whether the ring is aromatic, and whether that atom can act as a base." },
      { heading: "One question about the N", body: "Ask one thing of the N. Does it already have a ring double bond? Pyridine's N does and pyrrole's does not, and that one difference sends their lone pairs to different places.", draw: [{ beat: "u2-het-meet-contrast" }] },
      { heading: "Where each pair goes", body: "In pyridine the C=N pi bond already uses the N's p orbital. With that orbital taken, the lone pair goes into an sp2 orbital, so it lies in the plane, pointing away from the ring. Pyrrole's N has no such bond. Its p orbital is free for the pair, and with the pair in, the ring counts 6 pi electrons.", draw: [{ beat: "u2-het-pyrrole-pair" }] },
      { heading: "A free pair is a base", body: "A lone pair outside the pi system is free to grab a proton, and pyridine's is outside. Pyrrole has to use its pair to make the aromatic six, so pyrrole is a very weak base.", draw: [{ beat: "u2-het-protonate" }] },
      { heading: "Take this with you", body: "The same question works on an O. Furan's O has no ring double bond, so one of its two pairs goes into the ring. That gives 6 pi electrons, and the other pair points out, in the plane." },
    ],
  },
  // 30 Nov 2026 (UNIT-2-PLAN): the NEW phenol lesson. Every card restates its own pool's explanations. Draft.
  "u2-phenol": {
    minutes: 3,
    uses: ["u2:induction", "u2:ring-resonance", "u2:keq-pka"],
    cards: [
      { heading: "Why this lesson is here", body: "Unit 3 asks where a group on a ring sends the next one. The reasoning starts here, on an acid you can measure. Ethanol and phenol are both R-OH. What is bonded to the O decides how acidic it is." },
      { heading: "The charge goes onto the ring", body: "Phenoxide's charge lands on the ortho and para carbons. A group sitting on one of those carbons can share the charge by resonance. A group at meta cannot.", draw: [{ beat: "u2-phen-meet-reach" }] },
      { heading: "Take it or push more in", body: "Phenols with a donor on the ring are less acidic, because the donor concentrates the base's charge. A withdrawer at ortho or para does the opposite. It takes the charge onto itself, which steadies the base.", draw: [{ beat: "u2-phen-cresol" }] },
      { heading: "Where it sits decides how", body: "A withdrawing group works by two routes. At ortho and para it can take the charge by resonance. At meta only induction, the pull through the bonds, is left.", draw: [{ beat: "u2-phen-worked" }] },
      { heading: "Take this with you", body: "Ask two things of every group on the ring. Does it take charge or push more in? And does it sit where the charge reaches? Unit 3 asks the same two questions of a cation." },
    ],
  },
  "u2-ewg-edg": {
    minutes: 3,
    uses: ["u2:induction", "u2:ring-resonance", "u2:hetero-rings"],
    cards: [
      { heading: "Why Unit 3 needs this", body: "Unit 3 asks where an electrophile goes and how fast. Both answers depend on whether a group on the ring gives electrons or takes them. Induction and resonance are the two routes a group has, and you now know both." },
      { heading: "Donors push by resonance", body: "A lone pair next to a ring can donate into it by resonance, because the pair sits beside the ring's pi system and can be pushed into it. Put OH, OR or NR2 on a ring and it donates this way.", draw: [{ beat: "u2t-ewg-meet-anisole" }] },
      { heading: "Withdrawers pull", body: "A group that pulls through the pi system withdraws by resonance and leaves the ortho and para carbons electron poor. CF3 cannot do that. Its carbon is sp3, which cuts it off from the pi system, so it works by induction alone.", draw: [{ beat: "u2t-ewg-meet-nitro" }] },
      { heading: "The halogen compromise", body: "For Cl the pull through the sigma bond outweighs the donation, so chlorobenzene reacts a little slower than benzene. The donation still sends attack ortho and para.", draw: [{ beat: "u2t-ewg-halogen" }] },
      { heading: "Take this with you", body: "A group reaches the ring through its sigma bond or through the pi system. Either way, an electrophile wants electrons, so a donor speeds the reaction and a withdrawer slows it." },
    ],
  },
  "u2-nmr": {
    minutes: 2,
    uses: ["u2:huckel", "u2:ring-size"],
    cards: [
      { heading: "Why a spectrum can tell", body: "Counting is one way to judge a ring. A flat ring of shared electrons also makes its own magnetic effect, and that shows up in the spectrum. Unit 6 covers the rest of NMR." },
      { heading: "Outside, deshielded", body: "Aromatic H, about 6.5 to 8 ppm, sit downfield of vinylic H because the ring current adds to the field outside the ring.", draw: [{ beat: "u2-nmr-meet-downfield" }] },
      { heading: "Inside, shielded", body: "The ring current deshields H outside an aromatic ring and shields H inside it. [18]Annulene's inner H land below 0 ppm. Only an aromatic ring has a ring current, so a reading like that tells you the ring is aromatic.", draw: [{ beat: "u2-nmr-meet-inner" }] },
      { heading: "Take this with you", body: "Classify the ring first, then read the band. Only an aromatic ring has a ring current, so a nonaromatic tub like COT shows vinylic H instead." },
    ],
  },
  "u3-arenium": {
    minutes: 3,
    uses: ["u2:ring-resonance", "u2:huckel", "u1:cation-ranking"],
    cards: [
      { heading: "Why one mechanism covers the unit", body: "Every reaction in this unit is the same three moves with a different electrophile. Learn them once here, since no later lesson needs a new mechanism." },
      { heading: "Attack makes sp3", body: "The attacked carbon goes sp3. One sp3 carbon breaks the ring's loop of p orbitals, so the sigma complex is not aromatic.", draw: [{ beat: "u3-aren-sp3" }] },
      { heading: "The cation is spread", body: "The arenium (sigma complex) cation spreads its + over three carbons, the two ortho to the sp3 carbon and the one para to it. The sp3 carbon never carries it, because it has no p orbital to hold the charge.", draw: [{ beat: "u3-aren-meet-where" }] },
      { heading: "Lose H+ to come back", body: "A base takes the H+ off the sp3 carbon and the ring is aromatic again. That is why the ring substitutes instead of adding. Substitution keeps the aromatic ring, where addition would destroy it.", draw: [{ beat: "u3-aren-rearom" }] },
      { heading: "Take this with you", body: "Attack, spread the cation over three carbons, lose H+. More resonance forms mean a more stable cation, so attack at that carbon is faster. Directing effects all come from that one comparison." },
    ],
  },
  "u3-directing": {
    minutes: 3,
    uses: ["u3:arenium", "u2:donor-withdrawer", "u2:induction"],
    cards: [
      { heading: "Why position matters", body: "A substituted ring has more than one place left to react, and which one wins sets what you can make. You already know donors and withdrawers. Now see what they do to the arenium cation." },
      { heading: "Donors favour ortho and para", body: "Ortho or para attack lets one form put the + on the carbon carrying the group. A group that can stabilise a cation there adds an extra, better form, which meta attack never gets.", draw: [{ beat: "u3-aren-tert" }] },
      { heading: "Lone pair on the first atom", body: "OH is an o/p director and a strong activator, because oxygen's lone pair stabilises the sigma complex.", draw: [{ beat: "u3-dir-phenol" }] },
      { heading: "Withdrawers send meta", body: "A nitrile is a meta director and a deactivator. Meta attack is the only one that keeps the + away from the carbon carrying the withdrawer, so it is the least bad choice.", draw: [{ beat: "u3-dir-cn" }] },
      { heading: "The halogen exception", body: "Halogens deactivate the ring but direct o/p, since two effects pull different ways. Induction sets the rate and the lone pair sets the position.", draw: [{ beat: "u3-dir-bromo" }] },
      { heading: "Reason it, do not recall it", body: "For any group, ask which attack lets the + sit beside the group, then whether the group helps or hurts there. The two answers give you the position and the speed.", draw: [{ beat: "u3-dir-why-nitro" }] },
    ],
  },
  "u3-halo": {
    minutes: 2,
    uses: ["u3:arenium", "u3:directing"],
    cards: [
      { heading: "The first real reaction", body: "Now the arenium mechanism gets an electrophile. Halogenation is the simplest, so it is the place to see the three moves with nothing else in the way." },
      { heading: "The Lewis acid helps", body: "Cl2 with its matching Lewis acid FeCl3 puts one Cl on the ring in place of one H. The Lewis acid carries the same halogen so it cannot scramble the product.", draw: [{ beat: "u3-halo-cl" }] },
      { heading: "Directing still applies", body: "OMe is an o/p director, because para attack gets the extra form where oxygen's lone pair holds the +. So the ring you start with decides where the halogen lands.", draw: [{ beat: "u3-halo-anisole" }] },
      { heading: "Ring or side chain", body: "With a Lewis acid the ring is attacked, since the Lewis acid makes an electrophile for the pi electrons. The benzylic C-H needs radical conditions instead.", draw: [{ beat: "u3-halo-vs-nbs" }] },
    ],
  },
  "u3-nitration": {
    minutes: 2,
    uses: ["u3:arenium", "u3:directing"],
    cards: [
      { heading: "Why nitration matters", body: "A nitro group is the standard way to put nitrogen on a ring. It also changes how the ring reacts, so nitration is a step you will place on purpose in a synthesis." },
      { heading: "The nitronium ion", body: "The nitronium ion, NO2+, is the electrophile. The ring's pi electrons need a positive target to attack, which is what its + gives them.", draw: [{ beat: "u3-nit-electrophile" }] },
      { heading: "It stops at one", body: "A nitro group is a deactivator, so the mononitro product is less reactive than benzene and the reaction stops at one.", draw: [{ beat: "u3-nit-stop" }] },
      { heading: "The next group goes meta", body: "The first nitro group directs the second one meta, which gives 1,3-dinitrobenzene. It also slows the second nitration down.", draw: [{ beat: "u3-nit-second" }] },
    ],
  },
  "u3-sulfo": {
    minutes: 2,
    uses: ["u3:arenium", "u3:directing"],
    cards: [
      { heading: "The reaction that can be undone", body: "Almost every reaction here runs one way. Sulfonation can be reversed, which makes it useful later as a blocking group you can take back off." },
      { heading: "Adds SO3H", body: "Sulfonation puts SO3H on the ring through a new C-S bond and gives benzenesulfonic acid. One ring H is replaced, so the ring stays aromatic.", draw: [{ beat: "u3-sul-meet" }] },
      { heading: "Runs backwards in hot dilute acid", body: "Hot dilute acid takes the SO3H off and puts H back. That is desulfonation, so sulfonation is reversible.", draw: [{ beat: "u3-sul-reverse" }] },
      { heading: "A meta director", body: "SO3H is a meta director and a deactivator, the same class as NO2, so it sends a second group meta and slows the ring down.", draw: [{ beat: "u3-sul-directs" }] },
    ],
  },
  "u3-fc-alkyl": {
    minutes: 3,
    uses: ["u3:arenium", "u3:directing", "u1:cation-ranking"],
    cards: [
      { heading: "A reaction taught as a warning", body: "Friedel-Crafts alkylation looks like the obvious way to add a carbon chain. It is taught here mainly for how it goes wrong, because exams ask about those failures." },
      { heading: "The cation may move", body: "The cation from 1-chloropropane ends up secondary after a hydride shift, and the ring bonds to that carbon. The shift happens because a secondary cation is more stable than a primary one, the ranking from Unit 1.", draw: [{ beat: "u3-alk-propyl" }] },
      { heading: "It does not stop", body: "Each alkyl group activates the ring, so the product outcompetes benzene. That is polyalkylation.", draw: [{ beat: "u3-alk-poly" }] },
      { heading: "It fails on a withdrawer", body: "Friedel-Crafts fails on rings carrying a strong withdrawer such as NO2, because a nitro group leaves the ring too electron poor to attack.", draw: [{ beat: "u3-alk-fails" }] },
    ],
  },
  "u3-fc-acyl": {
    minutes: 2,
    uses: ["u3:fc-alkyl", "u3:directing"],
    cards: [
      { heading: "The fix for both failures", body: "Alkylation rearranged and kept going. Acylation fixes both problems, which is why it is the preferred way to put a carbon chain on a ring." },
      { heading: "An electrophile that cannot move", body: "The acylium ion has a resonance form with C triple bond O+, which is why it never rearranges. The chain arrives unrearranged.", draw: [{ beat: "u3-acyl-ion" }] },
      { heading: "It stops after one", body: "The aryl ketone is a deactivated ring, so acylation stops at one. Alkylation has the opposite problem.", draw: [{ beat: "u3-acyl-once" }] },
      { heading: "Still blocked by a withdrawer", body: "Acylation and alkylation both fail on rings carrying a strong withdrawer such as NO2. The fix for rearranging does nothing for a ring that is too electron poor to attack.", draw: [{ beat: "u3-acyl-fails" }] },
    ],
  },
  "u3-blocking": {
    minutes: 2,
    uses: ["u3:sulfonation", "u3:directing"],
    cards: [
      { heading: "Why block at all", body: "An o/p director gives both ortho and para, and separating them is slow and wasteful. If you want only ortho, you can make para unavailable for a while, so the electrophile has nowhere else to go." },
      { heading: "Without a blocker", body: "CH3 directs both ortho and para, so both form. Blocking para is how you get the ortho product cleanly.", draw: [{ beat: "u3-blk-without" }] },
      { heading: "Why SO3H", body: "A blocking group must come off at the end. SO3H can, because sulfonation is reversible. Nitration is not, and reducing NO2 only leaves NH2 behind.", draw: [{ beat: "u3-blk-why-so3h" }] },
      { heading: "Three steps", body: "With para blocked, CH3 steers bromine ortho, and SO3H agrees because that carbon is meta to it. Removing the blocker leaves the ortho product.", draw: [{ beat: "u3-blk-step2" }] },
    ],
  },
  "u3-nitro-red": {
    minutes: 2,
    uses: ["u3:nitration", "u3:directing"],
    cards: [
      { heading: "The bridge to amines", body: "Nitration put a meta director on the ring. Reducing it turns that into an amine, and the ring swings to the other end of the ladder, so you can plan a sequence around that swing." },
      { heading: "Every NO2 becomes NH2", body: "Nitro reduction turns each ArNO2 into ArNH2. Nothing else on the ring changes, so any other group is still in its place afterwards.", draw: [{ beat: "u3-nred-mnt" }] },
      { heading: "The director flips", body: "Reducing NO2 to NH2 flips the ring from a meta deactivator to an o/p activator, because the new N has a lone pair on the first atom.", draw: [{ beat: "u3-nred-flip" }] },
    ],
  },
  "u3-c-to-ch2": {
    minutes: 2,
    uses: ["u3:fc-acyl", "u3:fc-alkyl"],
    cards: [
      { heading: "A straight chain at last", body: "Direct alkylation rearranges. Acylating first and then removing the oxygen gives the straight chain you wanted, because the acyl group cannot rearrange on the way in." },
      { heading: "C=O becomes CH2", body: "Clemmensen (or Wolff-Kishner) turns the aryl ketone's C=O into CH2, so acetophenone gives ethylbenzene.", draw: [{ beat: "u3-ch2-meet" }] },
      { heading: "Why two steps beat one", body: "Acylate, then reduce. The acyl group goes on straight and C=O becomes CH2. Direct alkylation gives mainly isopropylbenzene instead, since its cation shifts before the ring can bond.", draw: [{ beat: "u3-ch2-why" }] },
      { heading: "The director flips again", body: "Reducing the ketone flips the director. Acyl (meta, deactivating) becomes alkyl (o/p, activating), so order matters in a synthesis.", draw: [{ beat: "u3-ch2-flip" }] },
    ],
  },
  "u3-benzylic-ox": {
    minutes: 2,
    uses: ["u3:directing", "u1:allylic"],
    cards: [
      { heading: "Benzylic is the allylic idea again", body: "A carbon next to a ring has a radical or cation the ring can share, the way an allylic carbon does in Unit 1, so this carbon is the one that reacts." },
      { heading: "Cut back to COOH", body: "Every side chain with a benzylic H is cut back to COOH, since KMnO4 starts at that H. A side chain with no benzylic H survives.", draw: [{ beat: "u3-box-ethyl" }] },
      { heading: "Nothing to start on", body: "The carbon bonded to the ring has no H, so KMnO4 has nowhere to start. tert-Butyl groups survive.", draw: [{ beat: "u3-box-tbu-alone" }] },
      { heading: "The director flips", body: "Oxidising CH3 to COOH flips o/p to meta, which lets you reach meta patterns an alkyl group cannot give.", draw: [{ beat: "u3-box-flip" }] },
    ],
  },
  "u3-activation": {
    minutes: 2,
    uses: ["u3:directing", "u2:induction", "u2:energy-keq"],
    cards: [
      { heading: "Why speed matters", body: "Directing told you where a group sends the electrophile. The second question is how fast the ring reacts at all. When two rings share one flask, the faster ring takes the electrophile." },
      { heading: "A lone pair speeds the ring", body: "A group with a lone pair on its first atom adds a form to ortho and para attack. Those cations are steadier, so the ring is faster.", draw: [{ beat: "u3-dir-why-fast" }] },
      { heading: "Five tiers, fastest first", body: "Lone pair donors come first, then alkyls, then plain benzene, then halogens, then withdrawers. The more a group feeds the ring, the faster the attack.", draw: [{ beat: "u3-act-pair" }] },
      { heading: "Halogens are the exception", body: "Direction and speed are two questions. A halogen's lone pair decides where the electrophile goes, while its pull through the sigma bond makes the ring slower than benzene.", draw: [{ beat: "u3-act-halo-tier" }] },
      { heading: "Take this with you", body: "Look at the first atom on each ring and put the ring in its tier. Read the order off the tiers. Only rank rings that sit in different tiers." },
    ],
  },
  "u3-two-groups": {
    minutes: 2,
    uses: ["u3:activation", "u3:directing"],
    cards: [
      { heading: "Why two groups", body: "Many exam rings carry two groups already. Each group has its own favourite carbons, so you need a rule for whose carbons win." },
      { heading: "When they agree", body: "Sometimes both groups point at the same carbons. CH3 sends Br ortho to itself and NO2 sends it meta to itself, and on 4-nitrotoluene those are the same carbons.", draw: [{ beat: "u3-dir-agree" }] },
      { heading: "When they disagree", body: "When two groups disagree, the group in the faster tier wins, because it lowers the barrier to its own sites the most. A methyl outranks a chlorine.", draw: [{ beat: "u3-two-alkyl-halo" }] },
      { heading: "One product, not a mess", body: "Two groups do not always give a mixture. When both point at one carbon, or one group clearly outranks the other, one carbon is the main site.", draw: [{ beat: "u3-two-one-site" }] },
      { heading: "Take this with you", body: "Classify both groups and find the one in the faster tier. Send the new group where that group points, then check whether the other group agrees." },
    ],
  },
  "u3-seq-flip": {
    minutes: 2,
    uses: ["u3:sequencing", "u3:nitro-reduction", "u3:benzylic-ox", "u3:carbonyl-to-ch2"],
    cards: [
      { heading: "Why flip on purpose", body: "Sometimes no group you can put on points where the target needs. A group that changes class later lets you steer first and convert it after." },
      { heading: "The three flips", body: "Oxidation and reduction change the first atom on the ring, and with it the class. KMnO4 turns o/p CH3 into meta COOH. Reducing NO2 or a ketone turns a meta group into an o/p one.", draw: [{ beat: "u3-flip-which" }] },
      { heading: "Steer, then flip", body: "Nitrate while the group on the ring points where you need it. CH3 sends NO2 para, so nitrate first, then let KMnO4 turn the CH3 into COOH.", draw: [{ beat: "u3-seq-pnba" }] },
      { heading: "Flip first for meta", body: "For a meta target, oxidise first. KMnO4 turns CH3 into COOH, a meta director, and nitration then goes meta to it.", draw: [{ beat: "u3-seq-mnba" }] },
      { heading: "Take this with you", body: "Ask what the group is now and what it will become. Do the directing step while it points the right way." },
    ],
  },
  "u3-synthesis": {
    minutes: 2,
    uses: ["u3:sequencing", "u3:flip-strategy", "u3:fc-acyl", "u3:fc-alkyl", "u3:carbonyl-to-ch2"],
    cards: [
      { heading: "The exam's long question", body: "A synthesis question gives you a start and a target and asks for every step. This lesson puts the unit's tools together in that shape." },
      { heading: "Count the carbons first", body: "A straight chain needs acylate, then reduce. The acyl group cannot rearrange on the way in, and the C=O is then taken down to CH2.", draw: [{ beat: "u3-syn-butyl" }] },
      { heading: "Order still decides", body: "Put the chain on by acylation, then take the C=O down to CH2 before nitrating. The alkyl group then sends NO2 para, and reducing NO2 last gives the amine.", draw: [{ beat: "u3-syn-propylaniline" }] },
      { heading: "What to write", body: "A synthesis answer lists the reagents and the product of each step. It does not need the mechanism, and it does need every step.", draw: [{ beat: "u3-syn-exam-rule" }] },
      { heading: "Take this with you", body: "Count the target's carbons, then work back one group at a time. Put on first the group that points where the next one must go." },
    ],
  },
  "u3-sequencing": {
    minutes: 3,
    // 30 Nov 2026 (UNIT-3-PLAN): blocking comes after this lesson now, and no card here uses it.
    uses: ["u3:directing", "u3:nitro-reduction", "u3:fc-acyl", "u3:benzylic-ox", "u3:carbonyl-to-ch2"],
    cards: [
      { heading: "Where the unit has been heading", body: "Each earlier lesson was a tool. A synthesis question asks which tool to use first, because every group you add changes where the next one goes." },
      { heading: "Put the director on first", body: "Put the group that directs where you need on first. For 1-bromo-3-nitrobenzene that means nitrate, then brominate.", draw: [{ beat: "u3-seq-mbr" }] },
      { heading: "Reduce last", body: "NO2 is the meta director you need, so nitrate first and brominate while it is still NO2. Reduce NO2 to NH2 last, because NH2 is an o/p director and would send the Br ortho and para.", draw: [{ beat: "u3-seq-mbra" }] },
      { heading: "Friedel-Crafts before a withdrawer", body: "Do the Friedel-Crafts step before any strong withdrawer goes on, since Friedel-Crafts fails on a ring carrying NO2. Acylate, then nitrate.", draw: [{ beat: "u3-seq-acyl-first" }] },
    ],
  },
  "u2-nomen": {
    minutes: 2,
    uses: ["u2:donor-withdrawer"],
    cards: [
      { heading: "Why position has names", body: "A second group can land in more than one kind of place on a ring, and the places react differently. One word, ortho, meta or para, says which place you mean, so you can talk about a reaction before you draw it." },
      { heading: "Donors make o and p matter", body: "A donor like OCH3 or OH puts negative charge on the ortho and para carbons. That is why o and p are the positions that matter.", draw: [{ beat: "u2-nom-res-donor" }] },
      { heading: "Count the ring bonds", body: "Count the ring bonds between the two groups. One is ortho, two is meta, three is para, so groups on C1 and C3 are meta.", draw: [{ beat: "u2-nom-meta" }] },
      { heading: "Common parents", body: "COOH on benzene is benzoic acid. To tell the carbonyl parents apart, read what sits on the carbonyl carbon, which will be H, CH3 or OH.", draw: [{ beat: "u2-nom-benzoic" }] },
      { heading: "Take this with you", body: "Use o, m or p only when two groups are on the ring, because each word compares exactly two groups. With three or more, give each group a number.", draw: [{ beat: "u2-nom-why-numbers" }] },
    ],
  },
  "u2-nomen-priority": {
    minutes: 2,
    uses: ["u2:opm"],
    cards: [
      { heading: "Why you need a rule", body: "The position words stop working at three groups. Then every chemist needs the same answers about which group names the compound and where the numbering starts." },
      { heading: "Rank the groups", body: "The highest group takes the suffix, which makes it the group that names the compound. The rest become prefixes. The order runs acid, then ester, amide, nitrile, aldehyde, ketone, alcohol, amine.", draw: [{ beat: "u2t-np-acid" }] },
      { heading: "The top group is carbon 1", body: "The group with the suffix is carbon 1. Then go whichever way round gives the lowest set of locants to the rest. Here 2,4 beats 4,6.", draw: [{ beat: "u2t-np-locants" }] },
      { heading: "Break a tie alphabetically", body: "Lowest locants come first. The alphabet only matters when both directions give the same set, and then the group that comes first alphabetically gets the lower number.", draw: [{ beat: "u2t-np-alpha" }] },
      { heading: "Take this with you", body: "Rank the groups, number from the top one, take the lowest set, then break any tie alphabetically. Nitro and halogens are not on the list at all, so they are only ever prefixes." },
    ],
  },
  "u3-benzylic-br": {
    minutes: 2,
    uses: ["u3:halogenation", "u1:allylic-halogenation"],
    cards: [
      { heading: "Same element, other place", body: "Ring bromination and side-chain bromination both put Br on a molecule, but the conditions choose the place. Light with NBS goes after the side chain, for the same reason an allylic C-H reacts in Unit 1." },
      { heading: "The benzylic carbon", body: "NBS and light brominate the benzylic carbon, the sp3 carbon bonded to the ring. That carbon reacts because the ring stabilises its radical.", draw: [{ beat: "u3-bbr-meet" }] },
      { heading: "A longer chain", body: "In propylbenzene the Br still goes on the carbon bonded to the ring, because that is the one whose radical the ring can share.", draw: [{ beat: "u3-bbr-propyl" }] },
      { heading: "Nothing for the radical to take", body: "With no benzylic H there is no benzylic bromination. In tert-butylbenzene the carbon bonded to the ring holds no H, so the radical has nothing to take.", draw: [{ beat: "u3-bbr-tbu" }] },
      { heading: "Take this with you", body: "Find the carbon bonded to the ring and count its H. With one or more, Br goes there, since that is the radical the ring can share. With none, nothing happens." },
    ],
  },
  "u3-birch": {
    minutes: 2,
    uses: ["u3:directing", "u2:donor-withdrawer"],
    cards: [
      { heading: "The one that gives up the ring", body: "Every reaction so far kept the ring aromatic. Birch reduction adds H and gives the ring up on purpose, and the donor and withdrawer ideas you already know decide where the H goes." },
      { heading: "Two para carbons pick up H", body: "Birch reduction adds H to two para carbons and leaves a nonconjugated 1,4-diene, because the two new sp3 carbons sit between the remaining C=C bonds.", draw: [{ beat: "u3-bir-meet" }] },
      { heading: "A donor stays on a C=C", body: "With a donor such as OCH3, the ring carbon holding the donor stays on a C=C, which means the two carbons that take H are the ones away from it.", draw: [{ beat: "u3-bir-anisole" }] },
      { heading: "A withdrawer takes the H", body: "A withdrawer's ring carbon is the one that picks up H, so the COOH sits on an sp3 carbon in the product.", draw: [{ beat: "u3-bir-acid" }] },
      { heading: "Not aromatic any more", body: "The Birch product has isolated C=C bonds and no aromaticity, since its two sp3 carbons break the loop of p orbitals.", draw: [{ beat: "u3-bir-conj" }] },
    ],
  },
  // 30 Nov 2026 (UNIT-3-PLAN): the two side quests that gained a DRAFT pool that day.
  "u3-hetero-eas": {
    minutes: 2,
    uses: ["u3:hetero-eas", "u3:arenium", "u2:hetero-rings"],
    cards: [
      { heading: "The same method, a new ring", body: "Pyrrole and pyridine are aromatic rings with an N in the ring. The benzene method still works: attack one carbon, draw every form of the cation, and compare. The new question is what the N does when the + reaches it." },
      { heading: "Pyrrole's N keeps an octet", body: "In pyrrole the N has a lone pair it can share. When the + sits beside it, N makes a C=N+ bond, and every atom in that form has an octet.", draw: [{ beat: "u3-het-n-form" }] },
      { heading: "Pyrrole picks C2", body: "Attack at C2 gives a cation with three forms, while C3 gives two. More forms make a more stable cation, so attack at C2 is faster.", draw: [{ beat: "u3-het-why-site" }] },
      { heading: "Pyridine's N cannot help", body: "Attack at C4 (or C2) walks the + onto N. Pyridine's N has no spare pair to give the ring, so that form leaves N with six electrons. Only C3 attack keeps the + off N.", draw: [{ beat: "u3-het-pyr-bad" }] },
      { heading: "Take this with you", body: "Count the forms and check N in each one. Pyrrole's N helps hold the + with an octet, and pyridine's N can only hold it with six electrons. That picks C2 for pyrrole and C3 for pyridine." },
    ],
  },
  "u3-gk": {
    minutes: 2,
    uses: ["u3:formylation", "u3:fc-acyl"],
    cards: [
      { heading: "The smallest acyl group", body: "Acylation puts a C=O group on the ring. Gattermann-Koch is the same idea with the smallest acyl group, H-C=O, so the ring gains an aldehyde. It is a named extra, which is why it sits beside the main line." },
      { heading: "Benzene to benzaldehyde", body: "CO and HCl with AlCl3 and CuCl put CHO on the ring in place of one H. That is a formylation.", draw: [{ beat: "u3-gk-meet" }] },
      { heading: "One carbon added", body: "Formylation adds one carbon, the C of the CHO. Counting carbons tells you which reagent a route needs.", draw: [{ beat: "u3-gk-carbon" }] },
      { heading: "The ring's group still decides", body: "CH3 is an o/p director, so on toluene the CHO lands ortho or para to it. Once CHO is on, it is a meta director for the next group.", draw: [{ beat: "u3-gk-toluene" }] },
      { heading: "Take this with you", body: "Gattermann-Koch is acylation with H-C=O. It adds one carbon, the group already on the ring picks the site, and the CHO it leaves sends the next group meta." },
    ],
  },
};

const step = (title: string, text: string, source: string, quote: string): WalkStep => ({ title, text, source, quote });

export const U23_WALKTHROUGHS: Readonly<Record<string, readonly WalkStep[]>> = {
  "u2-nomen": [
    step("See why position has names", "Donors and acceptors treat the three positions differently, so each position gets a name.", "u2-nom-res-donor", "That is why o and p are the positions that matter."),
    step("Count the bonds between groups", "The number of bonds between the groups is what names the position. Count along the ring from one to the other.", "u2-nom-meta", "Count the ring bonds between the two groups. One is ortho, two is meta, three is para."),
    step("Switch to numbers", "From three groups on, the position words no longer say enough, because each one only relates a pair of groups.", "u2-nom-why-numbers", "With three or more, give each group a number."),
  ],
  "u2-nomen-priority": [
    step("Rank the groups", "Find the group highest on the list. It sets the suffix, which leaves every other group as a prefix.", "u2t-np-acid", "the highest takes the suffix"),
    step("Fix carbon 1 and go round", "Start at the suffix group. Two directions are possible from there, so take the one that gives the lowest set of numbers.", "u2t-np-locants", "The group with the suffix is carbon 1."),
    step("Break a tie by alphabet", "If both directions give the same set, the alphabet decides. Otherwise it plays no part.", "u2t-np-alpha", "the group that comes first alphabetically gets the lower number"),
  ],
  "u2-induction": [
    step("Find the electronegative atom", "Ask which atom holds the shared pair closer. That atom pulls along the sigma bonds.", "u2t-ind-meet-bond", "Induction is that pull passed along a chain of sigma bonds"),
    step("Measure the distance", "Count the bonds between the atom and the acid group. The pull weakens at every bond, so fewer bonds means a stronger effect.", "u2t-ind-distance", "The closer the Cl is to the acid group, the stronger the acid"),
    step("Count the atoms", "At the same distance, two or three electronegative atoms pull harder than one because their pulls add up.", "u2t-ind-count", "each extra electronegative atom adds to the pull"),
  ],
  "u2-energy": [
    step("Compare Keq with the window", "Read the size of Keq or the energy gap. If it sits inside 10 to the minus 7 to 10 to the 7, then the step can run both ways.", "u2e-meet-window", "so the step runs both ways"),
    step("Spot the dead end", "A branch with no way on is only a detour. The step into it was reversible, so the reaction comes back.", "u2e-meet-deadend", "A reversible step can lead to a dead end"),
    step("Find the one way door", "Look for the first step that falls past the window. Nothing comes back through it, so from there you follow it down.", "u2e-first-door", "the reaction follows that path down the energy graph"),
    step("Pick the product", "Ask whether the steps can be undone. If they cannot, nothing goes back over a hump, so the lower one wins. If they can, the deeper well wins.", "u2e-kinetic-cold", "When the reaction is cold and irreversible, the product over the lower hump (kinetic) wins."),
  ],
  "u2-keq-pka": [
    step("Read the pKa values", "Write both values down before choosing a side. The higher one belongs to the weaker acid.", "u2t-keq-meet-weaker", "A higher pKa means a weaker acid"),
    step("Name the acid you would form", "Look at the acid on the product side. The proton settles where it is held more tightly, so the equilibrium rests on the weaker acid.", "u2t-keq-ethoxide-phenol", "The acid formed is the weaker one"),
    step("Size the gap", "Subtract the two pKa values. Keq is ten to the power of that gap, so each unit adds a factor of ten.", "u2t-keq-size-phenol", "Keq is ten to the power of the pKa gap"),
    step("Check the base against the acid", "A base only wins when its conjugate acid is weaker than the acid it meets, because otherwise the proton would rather stay put.", "u2t-keq-alkyne-base", "A base wins when its conjugate acid is weaker than the acid it meets"),
  ],
  "u2-resonance": [
    step("Move only electrons", "Resonance forms differ only in the pi electrons, and the atoms never move. Benzene's bonds all have one length because the real molecule is the blend.", "u2t-res-meet-lengths", "Resonance forms differ only in where the pi electrons are drawn"),
    step("Follow the charge round", "A charge beside a pi system runs to every carbon the p orbitals reach. In a closed ring that means all the way round.", "u2t-res-meet-cp", "In a ring of five p orbitals it runs all the way round"),
    step("Link it to acidity", "Compare the conjugate bases. The one that spreads its charge further is steadier, so its acid is stronger.", "u2t-res-cp-acid", "Acidity follows the conjugate base"),
  ],
  "u2-huckel": [
    step("Run the gate", "Check cyclic, a p orbital on every ring atom, then planar. One sp3 atom has no p orbital to offer, so it stops the process there.", "u2-huckel-meet-gate", "One sp3 carbon breaks the loop, so the ring is nonaromatic."),
    step("Count the pi electrons", "Each ring atom in a double bond gives one electron from its p orbital. Benzene has six such carbons, so it has 6.", "u2-huckel-meet-count", "Each carbon gives one electron from its p orbital."),
    step("Read n", "Take 2 off and divide by 4. A whole n means aromatic. If the count is 4n instead and the ring is flat, then it is antiaromatic.", "u2-huckel-cbd", "A flat ring with 4n pi electrons is antiaromatic."),
  ],
  "u2-charged": [
    step("Count the charged atom", "A lone pair in a p orbital counts 2. An empty p orbital counts 0, yet it still has a p orbital, so the loop stays whole.", "u2-chg-meet-cation", "An empty p orbital counts 0 electrons but keeps the ring of p orbitals unbroken."),
    step("Run the count", "Add the C=C electrons to the charged atom's share. The charge only changes that one share, so the rest is the same sum as for a neutral ring. Take 2 off and divide by 4.", "u2-chg-cp-anion", "The anion's lone pair joins the ring, which gives 6 pi electrons, so it is aromatic."),
    step("Use it on acidity", "Judge the conjugate base. An aromatic base is a very stable one, so the acid that forms it is stronger.", "u2-chg-acid-pick", "Judge an acid by its conjugate base. The more stable the base, the stronger the acid."),
  ],
  "u2-annulene": [
    step("Count from ring size", "In an annulene each carbon is in one C=C, so the pi count is the ring size.", "u2-ann-meet-size", "An annulene alternates C=C all the way round, so its pi count is its ring size"),
    step("Ask if it can stay flat", "A 4n ring that can bend, bends, because staying flat would make it antiaromatic. Once it bends, the p orbitals no longer overlap round the ring.", "u2-ann-cot", "COT would be antiaromatic if flat, so it bends into a tub."),
    step("Check inner crowding", "A twisted ring fails the planar test, so even a good count is not enough when inner atoms force a twist.", "u2-ann-10", "[10]Annulene has the right count but cannot lie flat because of its inner H atoms, so it is nonaromatic."),
  ],
  "u2-hetero": [
    step("Look for a ring double bond", "Check whether the heteroatom already sits in a ring double bond, because that bond would already be using its p orbital.", "u2-het-meet-contrast", "whether it already has a ring double bond"),
    step("Place the lone pair", "Pyridine's C=N bond has the p orbital, which leaves the lone pair in the plane. Where nothing claims the p orbital, as in pyrrole, the pair moves into it.", "u2-het-pyridine-pair", "Pyridine's N is in a C=N bond, so its pair sits in an sp2 orbital in the plane."),
    step("Predict the base", "A pair outside the pi system is free to take a proton. A pair inside it already belongs to the aromatic six, so that N is a poor base.", "u2-het-protonate", "Pyridine is a base because its pair is outside the pi system."),
  ],
  "u2-phenol": [
    step("Draw the base", "Acidity is argued on the base the acid makes, so draw the phenoxide first.", "u2-phen-why-base", "Acidity is argued on the conjugate base."),
    step("Follow the charge round", "Push the O's pair into the ring. The charge lands on the ortho and para carbons and skips meta.", "u2-phen-meet-reach", "Phenoxide's charge lands on the ortho and para carbons."),
    step("Ask what the group does", "A withdrawer at ortho or para takes the charge onto itself. A donor piles it back onto the O.", "u2-phen-ald-para", "That steadies the base, so 4-hydroxybenzaldehyde is the stronger acid."),
  ],
  "u2-ewg-edg": [
    step("Look for a lone pair on the first atom", "Check the atom bonded to the ring. If it has a lone pair, then it can push that pair into the ring by resonance.", "u2t-ewg-meet-anisole", "A lone pair next to a ring can donate into it by resonance."),
    step("Look for a pull through the pi system", "A group that pulls through the pi system draws density out of the ring, and the ortho and para carbons lose the most.", "u2t-ewg-meet-nitro", "A group that pulls through the pi system withdraws by resonance"),
    step("Decide the rate", "An electrophile is after electrons, so a donor speeds its attack and a withdrawer slows it.", "u2t-ewg-eas", "A donor raises the ring's density and speeds the reaction, and a withdrawer lowers it and slows it."),
  ],
  "u2-nmr": [
    step("Classify the ring first", "Only an aromatic ring has a ring current, so the band means nothing until you know the ring class.", "u2-nmr-thiophene", "Classify the ring first, then read the band."),
    step("Read outside the ring", "Outside an aromatic ring the current adds to the field. That deshields the H out there and moves them downfield.", "u2-nmr-meet-downfield", "Aromatic H, about 6.5 to 8 ppm, sit downfield of vinylic H"),
    step("Read inside the ring", "Inside the ring the current works against the field. It shields those H so strongly that they can fall below 0 ppm.", "u2-nmr-meet-inner", "The ring current deshields H outside an aromatic ring and shields H inside it."),
  ],
  "u3-arenium": [
    step("Attack and make sp3", "The attacked carbon goes sp3. That breaks the loop of p orbitals, so the ring is no longer aromatic.", "u3-aren-sp3", "The attacked carbon goes sp3."),
    step("Spread the cation", "The + sits on the two ortho carbons and the para carbon. It never reaches the sp3 carbon, which has no p orbital to carry it.", "u3-aren-count", "The sp3 carbon never carries it."),
    step("Lose H+", "A base takes H+ off the sp3 carbon. That carbon gets its p orbital back, so the ring is aromatic again.", "u3-aren-rearom", "A base takes the H+ off the sp3 carbon and the ring is aromatic again."),
  ],
  "u3-directing": [
    step("Draw the three attacks", "Draw ortho, meta and para attack and count the forms of each cation, since the attack with more forms is the faster one.", "u3-aren-anisole", "More forms make a more stable cation, so attack there is faster."),
    step("Look at the first atom", "A lone pair on the atom bonded to the ring makes the group an o/p director, because that pair can hold the + in an extra form.", "u3-dir-acetanilide", "The amide N has a lone pair on the first atom"),
    step("Handle the exception", "Halogens deactivate the ring but still direct o/p. Their pull slows the ring while their lone pair still picks the position.", "u3-dir-bromo", "induction sets the rate and the lone pair sets the position"),
  ],
  "u3-halo": [
    step("Match the halogen and the acid", "Use the Lewis acid of the same halogen, so no second halogen can end up on the ring.", "u3-halo-cl", "The Lewis acid carries the same halogen so it cannot scramble the product."),
    step("Apply the director", "The group already on the ring decides the position, which means an o/p director sends the halogen ortho and para.", "u3-halo-anisole", "OMe is an o/p director"),
  ],
  "u3-nitration": [
    step("Name the electrophile", "The acid mixture makes the nitronium ion, which is what attacks.", "u3-nit-electrophile", "The nitronium ion, NO2+, is the electrophile."),
    step("Expect one nitro group", "The product is less reactive than benzene, so the reaction stops.", "u3-nit-stop", "A nitro group is a deactivator"),
    step("Send the next group meta", "A nitro group is a meta director, so a second group goes meta to the first nitro.", "u3-nit-second", "The first nitro group directs the second one meta"),
  ],
  "u3-sulfo": [
    step("Add SO3H", "Sulfonation forms a C-S bond and replaces one ring H, the same substitution as every other reaction here.", "u3-sul-meet", "Sulfonation puts SO3H on the ring through a new C-S bond"),
    step("Reverse it with hot dilute acid", "Plenty of water and heat take the SO3H back off, which is possible only because this step is reversible.", "u3-sul-reverse", "Hot dilute acid takes the SO3H off and puts H back."),
  ],
  "u3-fc-alkyl": [
    step("Predict the cation first", "Rank the cation, then see if a shift makes it more stable before the ring bonds. If one does, then the ring bonds to the shifted carbon.", "u3-alk-propyl", "The cation from 1-chloropropane ends up secondary after a hydride shift"),
    step("Expect more than one alkyl group", "The product is more reactive than benzene, so it alkylates again.", "u3-alk-poly", "the product outcompetes benzene. This is polyalkylation"),
    step("Check the ring", "A strong withdrawer on the ring stops the reaction, since it leaves the ring too electron poor.", "u3-alk-fails", "Friedel-Crafts fails on rings carrying a strong withdrawer such as NO2."),
  ],
  "u3-fc-acyl": [
    step("Use the acylium ion", "The electrophile cannot rearrange, so the chain arrives straight.", "u3-acyl-ion", "Its resonance form with C triple bond O+ is why it never rearranges."),
    step("Expect one ketone", "The product ring is deactivated, so it stops after one.", "u3-acyl-once", "The aryl ketone is a deactivated ring, so acylation stops at one."),
  ],
  "u3-blocking": [
    step("Choose a group that comes off", "Sulfonation is reversible, so SO3H can be removed at the end.", "u3-blk-why-so3h", "A blocking group must come off at the end."),
    step("Let the director do the rest", "With para blocked, ortho is the only o/p seat left, so that is where the electrophile goes.", "u3-blk-step2", "With para blocked, CH3 steers bromine ortho"),
    step("Remove the blocker", "Hot dilute acid takes off only the SO3H, which leaves the ortho product.", "u3-blk-step3", "Removing the blocker leaves 2-bromotoluene"),
  ],
  "u3-nitro-red": [
    step("Reduce each nitro", "Every NO2 becomes NH2. Nothing else on the ring changes, so the other groups keep their places.", "u3-nred-mnt", "Nitro reduction turns each ArNO2 into ArNH2"),
    step("Note the flip", "The ring goes from a meta deactivator to an o/p activator, because NH2 has a lone pair on the atom bonded to the ring.", "u3-nred-flip", "Reducing NO2 to NH2 flips the ring from a meta deactivator to an o/p activator."),
  ],
  "u3-c-to-ch2": [
    step("Reduce the carbonyl", "The C=O becomes CH2. Only the oxygen goes, so the straight chain from the acylation stays straight.", "u3-ch2-meet", "Clemmensen (or Wolff-Kishner) turns the aryl ketone's C=O into CH2"),
    step("Choose acylate then reduce", "The acyl group goes on straight, so the result is not rearranged.", "u3-ch2-why", "The acyl group goes on straight and C=O becomes CH2"),
  ],
  "u3-benzylic-ox": [
    step("Find the benzylic H", "Look at the carbon bonded to the ring. It needs at least one H, since that H is where KMnO4 starts.", "u3-box-tbu-alone", "A tert-butyl group survives KMnO4 because it has no benzylic H."),
    step("Cut back to COOH", "However long the chain, it is cut back to one carbon, which ends up as COOH.", "u3-box-ethyl", "Every side chain with a benzylic H is cut back to COOH"),
    step("Note the flip", "A CH3 that was o/p becomes a COOH that is meta, so the next group lands somewhere else.", "u3-box-flip", "Oxidising CH3 to COOH flips o/p to meta."),
  ],
  "u3-sequencing": [
    step("Start from the director you need", "Put the group that directs where you need on first, because every group you add changes where the next one goes.", "u3-seq-mbr", "Put the group that directs where you need on first."),
    step("Change a group last", "A group you will reduce later still steers while it is on. Use it first, then reduce it at the end.", "u3-seq-mbra", "Reduce NO2 to NH2 last"),
    step("Do Friedel-Crafts early", "Do it before any strong withdrawer goes on, which would stop it.", "u3-seq-acyl-first", "Do the Friedel-Crafts step before any strong withdrawer goes on."),
  ],
  "u3-activation": [
    step("Classify the first atom", "Look at the atom bonded to the ring. A lone pair there feeds the cation, so that ring is fast.", "u3-act-pair", "A group with a lone pair on its first atom feeds the sigma complex"),
    step("Place each ring in its tier", "Put each ring in its tier, fastest first. Plain benzene sits in the middle.", "u3-act-halo-tier", "Halogens sit in the tier below plain benzene."),
    step("Keep direction and speed apart", "Ask where the group sends the electrophile, then ask how fast. A halogen gives different answers to the two.", "u3-act-slip-halo", "Direction and speed are two questions."),
  ],
  "u3-two-groups": [
    step("Find the faster tier", "Classify both groups. The one in the faster tier decides where the new group goes.", "u3-two-alkyl-halo", "the group in the faster tier wins"),
    step("Check whether they agree", "Look at where the other group points. Often it points at the same carbons.", "u3-dir-agree", "Here the two groups agree."),
    step("Expect one main site", "If both point at one carbon, or one group clearly wins, there is one main product.", "u3-two-one-site", "one carbon is the main site and one product forms"),
  ],
  "u3-seq-flip": [
    step("Name what the group will become", "Ask which step will change the group, and which class it ends up in.", "u3-flip-which", "Oxidation and reduction change the first atom on the ring, and with it the class."),
    step("Direct while it points the right way", "Put the next group on while the first group still points where the target needs it. Flip it after.", "u3-flip-slip-oxfirst", "Direct while the group still points the right way."),
  ],
  "u3-synthesis": [
    step("Count the carbons", "Count the carbons off the ring in the target. A straight chain of three or more means acylate first.", "u3-syn-butyl", "A straight chain needs acylate, then reduce."),
    step("Order the steps", "Decide which group must be on the ring when each new group arrives.", "u3-syn-why-reduce-first", "Reduce first because the class changes with the first atom."),
    step("Write reagents and products", "For each step, write what you add and what it makes.", "u3-syn-exam-rule", "A synthesis answer lists the reagents and the product of each step."),
  ],
  "u3-benzylic-br": [
    step("Find the benzylic carbon", "It is the sp3 carbon bonded to the ring, the one whose radical the ring can share.", "u3-bbr-meet", "the sp3 carbon bonded to the ring, whose radical the ring stabilises"),
    step("Check for a benzylic H", "The radical has to take an H from that carbon. With none there, nothing reacts.", "u3-bbr-tbu", "With no benzylic H there is no benzylic bromination."),
  ],
  "u3-birch": [
    step("Add H to two para carbons", "The two para carbons pick up H and go sp3, which leaves two separate C=C bonds.", "u3-bir-meet", "Birch reduction adds H to two para carbons and leaves a nonconjugated 1,4-diene."),
    step("Remember it is not aromatic", "Two sp3 carbons sit between the C=C bonds, so the loop of p orbitals is broken.", "u3-bir-conj", "The Birch product has isolated C=C bonds and no aromaticity."),
  ],
  "u3-hetero-eas": [
    step("Attack one carbon", "Put the electrophile on one ring carbon, then walk the + along the double bonds.", "u3-het-count-c3", "Attack at C3 puts the + on C2."),
    step("Check the N", "When the + reaches N, ask whether N keeps an octet or is left with six electrons.", "u3-het-pyr-bad", "Pyridine's N has no spare pair to give the ring"),
    step("Compare the sites", "The site whose cation has more forms, and no form with N short of an octet, is the one that reacts.", "u3-het-why-site", "More forms make a more stable cation"),
  ],
  "u3-gk": [
    step("Count the carbons", "CO brings one carbon, so the new group is CHO, not an acetyl group.", "u3-gk-carbon", "Formylation adds one carbon, the C of the CHO."),
    step("Find where it goes", "The group already on the ring picks the site, as in any EAS.", "u3-gk-toluene", "The ring's group still decides the position."),
  ],
};

const slot = (minutes: number, shows: readonly string[]): VideoSlot => ({ minutes, status: "not-filmed", shows });

/** The video lessons' slots. Nothing is filmed; the read-along cards are the script. */
export const U23_VIDEO_SLOTS: Readonly<Record<string, VideoSlot>> = {
  "u2-induction": slot(2, ["A polar bond with the pair pulled to one end", "The same pull one, two, three bonds away", "More atoms pulling at once"]),
  "u2-keq-pka": slot(2, ["Two pKa values side by side", "The proton moving to the weaker acid's side", "The gap counted off in factors of ten", "A base that wins and one that does not"]),
  "u2-energy": slot(3, ["A step with Keq inside the window", "A dead end and a one way door on one diagram", "Two products over a low hump and a high one"]),
  "u2-resonance": slot(2, ["Benzene's two drawings blending into one", "A charge running round a five-carbon ring", "Two conjugate bases compared"]),
  "u2-huckel": slot(3, ["The gate run on a ring, atom by atom", "Counting pi electrons carbon by carbon", "Aromatic and antiaromatic rings side by side"]),
  "u2-charged": slot(2, ["Cyclopentadiene losing H+", "Tropylium's empty p orbital", "Ranking three cations by ring class"]),
  "u2-annulene": slot(2, ["An 18-membered ring staying flat", "COT folding into a tub", "[10]Annulene's inner H clashing"]),
  "u2-hetero": slot(2, ["Pyridine and pyrrole drawn together", "Where each lone pair sits", "Which one takes a proton"]),
  "u2-phenol": slot(3, ["Phenoxide's charge walking onto the ortho and para carbons", "A para withdrawer taking the charge one step further, and a meta one that cannot", "The rubric as two questions"]),
  "u2-ewg-edg": slot(3, ["A lone pair donating into a ring", "A withdrawer leaving ortho and para poor", "The halogen compromise"]),
  "u2-nmr": slot(2, ["A ring current round a flat ring", "Outside H and inside H on one spectrum", "A nonaromatic tub for contrast"]),
  "u3-arenium": slot(3, ["The electrophile met by the pi cloud", "The cation spread over three carbons", "H+ leaving and the ring closing again"]),
  "u3-directing": slot(3, ["Ortho, meta and para attack compared", "A donor's extra resonance form", "A withdrawer's best attack"]),
  "u3-halo": slot(2, ["The Lewis acid making the electrophile", "The three arenium moves", "A directed product"]),
  "u3-nitration": slot(2, ["The nitronium ion forming", "Attack and loss of H+", "A second nitration going meta"]),
  "u3-sulfo": slot(2, ["SO3 adding to the ring", "Hot dilute acid running it backwards", "Why that matters later"]),
  "u3-fc-alkyl": slot(3, ["A primary cation shifting", "A product that reacts again", "A ring that refuses"]),
  "u3-fc-acyl": slot(2, ["The acylium ion", "A straight chain arriving", "One ketone and stop"]),
  "u3-blocking": slot(2, ["SO3H taking the para seat", "The electrophile forced ortho", "The blocker removed"]),
  "u3-nitro-red": slot(2, ["NO2 becoming NH2", "The ring's director flipping", "Where this leads"]),
  "u3-c-to-ch2": slot(2, ["C=O becoming CH2", "Acylate then reduce against direct alkylation", "The director flipping"]),
  "u3-benzylic-ox": slot(2, ["KMnO4 meeting a benzylic H", "A chain cut back to COOH", "A tert-butyl group that survives"]),
  "u3-activation": slot(2, ["Two rings in one flask of Br2", "A lone pair adding a form", "A halogen that steers o/p yet slows the ring"]),
  "u3-two-groups": slot(2, ["Two groups pointing at one carbon", "Two groups disagreeing", "The faster tier deciding"]),
  "u3-seq-flip": slot(2, ["CH3 steering, then becoming COOH", "The same steps in the other order", "The three flips side by side"]),
  "u3-synthesis": slot(2, ["Counting a target's carbons", "Acylate, reduce, then nitrate", "A route written step by step"]),
  "u3-sequencing": slot(3, ["A target and the group that must go first", "A flip used on purpose", "A Friedel-Crafts step placed early"]),
  "u2-nomen": slot(2, ["Two groups on a ring and the three positions between them", "A donor's charge landing on o and p", "A third group forcing numbers"]),
  "u2-nomen-priority": slot(2, ["A ring with three groups and no obvious parent", "The ranking list and the top group taking the suffix", "Two numberings compared, then a tie broken"]),
  "u3-benzylic-br": slot(2, ["NBS and light meeting a side chain", "The ring sharing a benzylic radical", "tert-Butylbenzene with no H to give"]),
  "u3-birch": slot(2, ["Na in liquid ammonia meeting a ring", "A donor's carbon staying on a C=C", "A product that is no longer aromatic"]),
  "u3-hetero-eas": slot(2, ["Pyrrole attacked at C2 and at C3", "The N holding the + with an octet", "Pyridine's N left with six electrons"]),
  "u3-gk": slot(2, ["CO and HCl meeting benzene", "One carbon added as CHO", "Toluene steering the CHO"]),
};
