"""Aromatic substitution on a ring that already has a group (28 Dec 2026, unit 3), and the data for the sandbox's
"Why this position?" view.

Two entries for gen_mechanisms.py, run and checked the way its own are: acetophenone and Cl2 (goes meta) and anisole
and Br2 (goes para). Acetophenone's C=O also holds FeCl3 in a real flask; that is left out, as the textbooks do.

The view's data is worked out here too, and nothing in it is typed from recall:
  - each step is one mapped template run by RDKit on the state before it, and its arrows come from the same diff of
    bonds and lone pairs as every sandbox step;
  - where each + or - sits, which form decides, and which atoms have full octets are read off the RDKit molecule. The
    captions are picked from those readings, and the script stops if a claim made in a line does not hold;
  - the crowding pictures are RDKit 3-D models of the products (MMFF, lowest of 40) laid flat on the ring's plane, with
    RDKit's van der Waals radii.

Sources opened for the chemistry: none were opened by this script's author on 28 Dec beyond the ones gen_mechanisms.py
already names for unit 3. The claims are the standard textbook ones and wait for the chemist's check.
"""

from __future__ import annotations

import json
import math

from rdkit import Chem
from rdkit.Chem import AllChem

# In the drawn ring, C1 holds the group. These read a ring carbon by its place, whichever way the double bonds run.
ACYL = "C(-[CH3])=O"
OME = "[O+0;X2]-[CH3]"
HAL = ".[{x}:3]-[{x}+:4]-[Fe-:5])>>([C:1](-[{x}:3])-[C+:2].[{x}+0:4]-[Fe-:5])"


def place_of(place: str, g: str) -> str:
    """A ring carbon by its place from the group, and by which neighbour its C=C is shared with."""
    return {
        "ipso": f"C(-{g})=C",
        "ortho_a": f"C=C(-{g})",  # its double bond is shared with the carbon holding the group
        "ortho_b": f"C1=CC=CC=C1-{g}",
        "para": f"C1=CC=C(-{g})C=C1",
        "meta_a": f"C1=CC(-{g})=CC=C1",
        "meta_b": f"C1=CC=CC(-{g})=C1",
    }[place]


def attack(place: str, g: str, x: str) -> str:
    return f"([C;R;$({place_of(place, g)}):1]=[C;R:2]" + HAL.format(x=x)


def entries(Entry, Step, Mistake, metal_halide_takes_h, numbered) -> list:
    def lewis(x: str) -> object:
        return Step("nucleophilic_attack", f"([{x}:1]-[{x}:2].[Fe+0:3])>>([{x}:1]-[{x}+:2]-[Fe-:3])",
                    f"One {x} gives a lone pair to iron, which is short of electrons. That {x} now carries a plus and pulls on the {x}-{x} pair.",
                    f"Step 1 · Fe{x}₃ is a Lewis acid. How does {x}₂ react with it?",
                    won_line=f"The {x} with the plus is a good leaving group, so the other {x} is ready to be attacked.")

    ring_h = "An Fe-{x} pair takes the H, which leaves as H{x}. The C-H pair drops into the ring as a C=C, so the ring is aromatic again."

    def clash(place: str, where: str) -> object:
        return Mistake(attack(place, ACYL, "Cl"), f"Cl can't go {where} easily here.",
                       f"You bonded Cl to {'an ortho carbon, next to the one' if where == 'ortho' else 'the para carbon, straight across from the one'} holding C=O.",
                       "From there, one form of the ion has its + on the carbon holding C=O. That C=O carbon is δ+ already, and two pluses side by side repel.",
                       "Follow the + round the ring for each carbon. Which attack keeps it away from C=O?", every=True, place=where)

    def ipso(g: str, x: str, name: str) -> object:
        return Mistake(attack("ipso", g, x), "That carbon has no H to lose.",
                       f"You bonded {x} to the carbon holding {name}.",
                       "The last step takes an H off the attacked carbon to make the ring aromatic again, and this carbon has none.",
                       "Pick a ring carbon that still has an H.")

    return [
        Entry(
            id="eas-chlorination-acetophenone", name="Chlorination with C=O", long_name="A ring that holds a C=O swaps an H for Cl, FeCl₃ catalyst",
            family="eas-chlorination", unit=3, title="Acetophenone and Cl₂ with FeCl₃",
            brief="Three steps. The ring already holds a group, so where Cl goes matters.",
            reactants=["ClCl", "Cl[Fe](Cl)Cl"], reagent_label="Cl₂, FeCl₃", conditions="Cl₂, FeCl₃ (cat.)",
            source_ref="OpenStax Organic Chemistry, 16.2 (chlorination) and 16.4 (substituent effects)",
            success_line="Cl went meta. That is the one attack whose ion never has its + on the carbon holding C=O.",
            product_ref=None, catalogue="3.2", fed=["CC(=O)c1ccccc1", "ClCl"], ring_h=True,
            # The product by its own rule, on the aromatic ring; with the acetyl group off, it is the catalogue's chlorobenzene.
            template="[cH:1]1[cH:2][c:3]([C:7]=[O:8])[cH:4][cH:5][cH:6]1.[Cl:9][Cl]>>[c:1]1([Cl:9])[c:2][c:3]([C:7]=[O:8])[c:4][c:5][c:6]1",
            then="[c:1]-[CX3](=O)[CH3]>>[c:1]", then_from=["c1ccccc1", "ClCl"],
            trunk=numbered([
                lewis("Cl"),
                Step("nucleophilic_attack", attack("meta_b", ACYL, "Cl"),
                     "A pi pair of the ring bonds to the electron-poor end Cl at a meta carbon. The Cl-Cl pair leaves with FeCl₄⁻.",
                     "Step 2 · Acetophenone is added. How does it react with the activated Cl₂?", add=["CC(=O)c1ccccc1"],
                     won_line="Three ring carbons share the plus, and none of them is the one holding C=O.", forms=True, alike="ring",
                     # The two meta carbons are the same, but in one drawn ring their C=C partners are an ortho and a para
                     # carbon. Read as one class, so either meta carbon's C=C is right. Where Cl lands is still checked.
                     partners=[f"[C;R;$({place_of('para', ACYL)}),$({place_of('ortho_b', ACYL)})]"],
                     mistakes=[clash("ortho_a", "ortho"), clash("para", "para"), ipso(ACYL, "Cl", "C=O")]),
                metal_halide_takes_h("Fe", "Cl", ring_h.format(x="Cl")),
            ]),
        ),
        Entry(
            id="eas-bromination-anisole", name="Bromination with OCH₃", long_name="A ring that holds OCH₃ swaps an H for Br, FeBr₃ catalyst",
            family="eas-bromination", unit=3, title="Anisole and Br₂ with FeBr₃",
            brief="Three steps. The ring already holds a group. Draw the main product.",
            reactants=["BrBr", "Br[Fe](Br)Br"], reagent_label="Br₂, FeBr₃", conditions="Br₂, FeBr₃ (cat.)",
            source_ref="OpenStax Organic Chemistry, 16.1 (bromination) and 16.4 (substituent effects)",
            success_line="Br went para. The O can share its lone pair with the ring from there, and Br has more room than it does at ortho.",
            product_ref=None, catalogue="3.1", fed=["COc1ccccc1", "BrBr"], ring_h=True,
            template="[cH:1]1[cH:2][cH:3][c:4]([O:7][CH3:8])[cH:5][cH:6]1.[Br:9][Br]>>[c:1]1([Br:9])[c:2][c:3][c:4]([O:7][CH3:8])[c:5][c:6]1",
            then="[c:1]-[OX2][CH3]>>[c:1]", then_from=["c1ccccc1", "BrBr"],
            trunk=numbered([
                lewis("Br"),
                Step("nucleophilic_attack", attack("para", OME, "Br"),
                     "A pi pair of the ring bonds to the electron-poor end Br at the para carbon. The Br-Br pair leaves with FeBr₄⁻.",
                     "Step 2 · Anisole is added. How does it react to give the main product?", add=["COc1ccccc1"],
                     won_line="Three ring carbons and the O share the plus.", forms=True, alike="ring",
                     mistakes=[
                         Mistake(attack("ortho_a", OME, "Br"), "Ortho forms too. It is the minor product.",
                                 "You bonded Br to a carbon next to the one holding OCH₃.",
                                 "O helps this ion as much as the para one, so some of it forms. Br is large, though, and OCH₃ is in its way here.",
                                 "Which carbon gets the same help from O and has more room?", every=True, place="ortho"),
                         Mistake(attack("meta_b", OME, "Br"), "O can't help from there.",
                                 "You bonded Br to a meta carbon, two along from the one holding OCH₃.",
                                 "The + then never lands on the carbon holding OCH₃, so O can't share a lone pair with it. This ion is harder to make.",
                                 "Follow the + round the ring. Which attack puts it next to O?", every=True, place="meta"),
                         ipso(OME, "Br", "OCH₃"),
                     ]),
                metal_halide_takes_h("Fe", "Br", ring_h.format(x="Br")),
            ]),
        ),
    ]


def ring_hydrogens(runs: list[tuple]) -> set[int]:
    """Every H on the ring. Drawing only the H that leaves would point at the carbon the student has to find."""
    out = set()
    for _st, before, _after, _arrows in runs:
        for a in before.GetAtoms():
            if a.IsInRingSize(6):
                out |= {n.GetIntProp("mapno") for n in a.GetNeighbors() if n.GetAtomicNum() == 1}
    return out


def one_class(classes: dict[str, int], m: Chem.Mol, patterns: list[str]) -> dict[str, int]:
    """The atoms each pattern finds share grading class (Step.partners)."""
    out = dict(classes)
    for p in patterns:
        ids = [f"a{m.GetAtomWithIdx(h[0]).GetIntProp('mapno')}" for h in m.GetSubstructMatches(Chem.MolFromSmarts(p))]
        ids = sorted({i for i in ids if i in out})
        for i in ids:
            out[i] = classes[ids[0]]
    return out


# ---------------------------------------------------------------------------
# "Why this position?"
# ---------------------------------------------------------------------------

DELOC = "electron_delocalisation"
OPEN_CO = "([O+0:1]=[C+0:2])>>([O-:1]-[C+:2])"
PLUS_ON = "([C+:1]-[C;R:2]=[99C;R:3])>>([C+0:1]=[C:2]-[99C+:3])"
O_GIVES_PI = "([O+0;X2:1]-[C;R:2]=[99C;R:3])>>([O+:1]=[C:2]-[99C-:3])"
MINUS_ON = "([C-:1]-[C;R:2]=[99C;R:3])>>([C+0:1]=[C:2]-[99C-:3])"
O_GIVES = "([O+0;X2:1]-[C+:2])>>([O+:1]=[C+0:2])"
RING_ATTACKS = "([99C;R:1]=[C;R:2].[{x}:3]-[{x}+:4]-[Fe-:5])>>([99C:1](-[{x}:3])-[C+:2].[{x}+0:4]-[Fe-:5])"
PLACES = ("ipso", "ortho", "meta", "para", "meta", "ortho")
SITES = ("ortho", "para", "meta")
AROMATIC_CC = 1.39  # the unit the crowding pictures are drawn in, angstroms


class Why:
    """One ring worked through: the ring at rest, then an attack at each place. `G` is gen_mechanisms, `W` its engine."""

    def __init__(self, G, eid: str, ring: str, x: str, acyl: bool):
        self.G, self.W, self.eid, self.x, self.acyl = G, G.W, eid, x, acyl
        self.group = "C=O" if acyl else "OCH₃"
        m, self.free = self.W.prepare(G.kekule_mol(ring), 1)
        self.ring_mol = self.W.seal(m)
        num = self.W.mapno
        first = next(a for a in self.ring_mol.GetAtoms() if a.IsInRing() and any(n.GetAtomicNum() > 1 and not n.IsInRing() for n in a.GetNeighbors()))
        walk = [first, next(b.GetOtherAtom(first) for b in first.GetBonds() if b.GetBondTypeAsDouble() == 2 and b.GetOtherAtom(first).IsInRing())]
        while len(walk) < 6:
            walk.append(next(n for n in walk[-1].GetNeighbors() if n.IsInRing() and n.GetIdx() != walk[-2].GetIdx()))
        self.r = [num(a) for a in walk]  # C1 to C6: C1 holds the group, and C1=C2, C3=C4 and C5=C6 are the drawn double bonds
        arm = next(n for n in first.GetNeighbors() if not n.IsInRing())
        self.arm = num(arm)
        self.o = num(arm) if not acyl else num(next(n for n in arm.GetNeighbors() if n.GetSymbol() == "O"))
        self.place = {i: PLACES[k] for k, i in enumerate(self.r)}
        self.pos = self.upright(self.W.free_layout(self.W.display_mol(self.ring_mol, set())))

    def upright(self, pos: dict) -> dict:
        """The ring with the group on top and C6 on the right, about its own middle: the same picture for every attack."""
        cx = sum(pos[i][0] for i in self.r) / 6
        cy = sum(pos[i][1] for i in self.r) / 6
        up = math.atan2(pos[self.r[0]][1] - cy, pos[self.r[0]][0] - cx)
        c, s = math.cos(math.pi / 2 - up), math.sin(math.pi / 2 - up)
        out = {i: (c * (x - cx) - s * (y - cy), s * (x - cx) + c * (y - cy)) for i, (x, y) in pos.items()}
        return out if out[self.r[5]][0] > 0 else {i: (-x, y) for i, (x, y) in out.items()}

    def step(self, state: Chem.Mol, smarts: str, to: int | None, where: str) -> tuple[Chem.Mol, list[dict]]:
        """One template, on the one place named `to` when the ring offers two ways round."""
        marked = Chem.Mol(state)
        for a in marked.GetAtoms():
            if self.W.mapno(a) == to:
                a.SetIsotope(99)
        after = self.W.apply_step(marked, smarts, where)
        for a in after.GetAtoms():
            a.SetIsotope(0)
        lp0, b0 = self.W.graph(state)
        lp1, b1 = self.W.graph(after)
        return after, self.W.derive_arrows(lp0, b0, lp1, b1, where, False)

    def charged(self, m: Chem.Mol, sign: int) -> list[int]:
        """The atoms of the ring's molecule with this charge."""
        frag = next(f for f in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False) if any(self.W.mapno(m.GetAtomWithIdx(i)) == self.r[0] for i in f))
        return [self.W.mapno(m.GetAtomWithIdx(i)) for i in frag if m.GetAtomWithIdx(i).GetFormalCharge() * sign > 0]

    def full(self, m: Chem.Mol) -> bool:
        """Every C and O of the ring's molecule has eight electrons."""
        frag = next(f for f in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False) if any(self.W.mapno(m.GetAtomWithIdx(i)) == self.r[0] for i in f))
        return all(self.W.electrons(m.GetAtomWithIdx(i)) == 8 for i in frag if m.GetAtomWithIdx(i).GetSymbol() in ("C", "O"))

    def check(self, ok: bool, claim: str) -> None:
        if not ok:
            self.G.fail(f"{self.eid} why: the drawing does not show that {claim}")

    def row(self, sid: str, kind: str, caption: str, before: Chem.Mol, after: Chem.Mol, arrows: list[dict], pos: dict, shown: set[int], **more) -> dict:
        hit = self.W.arrow_atoms(arrows)
        return {"id": sid, "kind": kind, "caption": self.G.text(caption, f"{self.eid} {sid}"),
                "from": {"species": self.W.gen_species(before, shown, pos, hit)},
                "to": {"species": self.W.gen_species(after, shown, pos, hit)}, "arrows": arrows, **more}

    # --- the ring at rest ---------------------------------------------------------------------------------------

    def ground(self) -> dict:
        r, state, rows = self.r, self.ring_mol, []
        if self.acyl:
            plan = [(OPEN_CO, None, "O pulls on the C=O. The pi pair goes up onto O, so O gets a minus and its carbon gets a plus."),
                    (PLUS_ON, r[1], "That carbon is short of electrons, so a ring pair moves toward it. Now the plus is on an ortho carbon."),
                    (PLUS_ON, r[3], "The next ring pair moves over. Now the plus is on the para carbon."),
                    (PLUS_ON, r[5], "One more pair, and the plus is on the other ortho carbon. It never stopped on a meta carbon.")]
        else:
            plan = [(O_GIVES_PI, r[1], "O gives a lone pair to the ring. A ring pair has to move over, so an ortho carbon gets a minus."),
                    (MINUS_ON, r[3], "That pair moves back in and pushes the next one over. Now the minus is on the para carbon."),
                    (MINUS_ON, r[5], "One more push, and the minus is on the other ortho carbon. It never stopped on a meta carbon.")]
        landed = []
        for k, (smarts, to, line) in enumerate(plan):
            after, arrows = self.step(state, smarts, to, f"{self.eid} why ground {k + 1}")
            on = [i for i in self.charged(after, 1 if self.acyl else -1) if i in r]
            landed += on
            rows.append(self.row(f"g-{k + 1}", DELOC, line, state, after, arrows, self.pos, set()))
            state = after
        self.check([self.place[i] for i in landed] == ["ortho", "para", "ortho"], "the charge visits ortho, para and ortho")
        line = ("C=O leaves the ortho and para carbons shortest of electrons. The ring attacks with electrons, so those are its worst places."
                if self.acyl else "OCH₃ gives the ortho and para carbons extra electrons. The ring attacks with electrons, so those are its best places.")
        return {"steps": rows, "line": self.G.text(line, f"{self.eid} ground line")}

    # --- one attack ---------------------------------------------------------------------------------------------

    def site(self, site: str) -> dict:
        r, x, num = self.r, self.x, self.W.mapno
        # Which carbon stands for each place: the one whose C=C sends the + round so that the deciding form comes last
        # when it can (ortho), and the only para carbon.
        k = {"ortho": 5, "para": 3, "meta": 2}[site]
        partner = {5: 4, 3: 2, 2: 3}[k]
        path = {5: [2, 0], 3: [0, 4], 2: [5, 1]}[k]
        reagent, _ = self.W.prepare(self.G.kekule_mol(f"{x}[{x}+][Fe-]({x})({x}){x}"), self.free)
        state = self.W.seal(self.W.combine(self.ring_mol, reagent))
        where = f"{self.eid} why {site}"
        shown = {num(n) for a in state.GetAtoms() if num(a) == r[k] for n in a.GetNeighbors() if n.GetAtomicNum() == 1}
        after, arrows = self.step(state, RING_ATTACKS.format(x=x), r[k], f"{where} 1")
        self.check(self.charged(after, 1) == [r[partner]], "the plus starts next to the attacked carbon")
        st = self.G.Step("nucleophilic_attack", "", f"The ring attacks at {'the para carbon' if site == 'para' else 'a meta carbon' if site == 'meta' else 'an ortho carbon'}. A pi pair bonds to {x}, and the next ring carbon is left with a plus.", "")
        start = self.set_beside({**self.pos, **self.h_place(shown, r[k])}, state, r[k], r[partner])
        pos = self.hold_still(start, after, r[k], min(shown))
        hit = self.W.arrow_atoms(arrows)
        line = f"The ring attacks at {'the para carbon' if site == 'para' else 'a meta carbon' if site == 'meta' else 'an ortho carbon'}. A pi pair bonds to {x}, and the next ring carbon is left with a plus."
        rows = [{"id": f"{site}-1", "kind": "nucleophilic_attack", "caption": self.G.text(line, where),
                 "from": {"species": self.W.gen_species(state, shown, start, hit)},
                 "to": {"species": self.W.gen_species(after, shown, pos, hit)}, "arrows": arrows}]
        forms = [self.form(after, shown, pos)]
        moves = [(PLUS_ON, r[i], None) for i in path]
        if not self.acyl and site != "meta":
            if path[-1] != 0:
                moves.append((PLUS_ON, r[0], "One arrow back, and the plus is on the carbon holding OCH₃ again."))
            moves.append((O_GIVES, None, "O gives that carbon a lone pair. Now every C and O has a full octet, so this form counts most."))
        for smarts, to, line in moves:
            before, n = after, len(rows) + 1
            after, arrows = self.step(before, smarts, to, f"{where} {n}")
            f = self.form(after, shown, pos)
            if line is None:
                if to == r[0]:
                    line = ("Now the plus is on the carbon holding C=O. That C=O carbon is already δ+, and two pluses side by side repel."
                            if self.acyl else "Now the plus is on the carbon holding OCH₃, right next to an O with lone pairs.")
                else:
                    line = f"A ring pair moves over, and the plus moves two carbons along, to {'the para carbon' if self.place[to] == 'para' else 'a meta carbon' if self.place[to] == 'meta' else 'an ortho carbon'}."
            rows.append(self.row(f"{site}-{n}", DELOC, line, before, after, arrows, pos, shown, **({"holdMs": 2600} if f["decides"] else {})))
            if f["plus"] not in [g["plus"] for g in forms]:
                forms.append(f)
        want = {"ortho": 1, "para": 1, "meta": 0}[site]
        self.check(sum(f["decides"] for f in forms) == want, f"{site} has {want} deciding form")
        self.check(len(forms) == (3 if self.acyl or site == "meta" else 4), f"{site} has the right number of forms")
        self.check((f"a{r[0]}" in [f["plus"] for f in forms]) == (site != "meta"), "only ortho and para put the plus on the carbon holding the group")
        if self.acyl:
            line = ("The plus never lands on the carbon holding C=O, so no two pluses sit side by side. This ion is the easiest of the three to make."
                    if site == "meta" else "One of the three forms puts the plus right beside the δ+ carbon of C=O. That makes this ion harder to make.")
        else:
            line = ("The plus never lands on the carbon holding OCH₃, so O can't help. Three forms, and every one has a carbon short of electrons."
                    if site == "meta" else "Four forms. In the fourth, O shares a lone pair and every C and O has a full octet. That makes this ion easier to make.")
        return {"id": site, "steps": rows, "forms": forms, "line": self.G.text(line, f"{where} line")}

    def set_beside(self, pos: dict, state: Chem.Mol, c: int, partner: int) -> dict:
        """The activated halogen beside the attacked carbon, on the side its C=C is on, lying out flat to the left or the
        right: the arrow is short and crosses nothing, and the picture stays wide enough to read on a phone."""
        disp = self.W.display_mol(state, set(pos))
        num = self.W.mapno
        free = self.W.free_layout(disp)
        atoms = {num(a): a for a in disp.GetAtoms() if num(a) not in pos}
        tip = next(i for i, a in atoms.items() if a.GetDegree() == 1 and a.GetNeighbors()[0].GetFormalCharge() == 1)
        inner = num(atoms[tip].GetNeighbors()[0])
        unit = math.dist(pos[self.r[0]], pos[self.r[1]])
        (cx, cy), (px, py) = pos[c], pos[partner]
        out = math.atan2(cy, cx)
        bend = (math.atan2(py, px) - out + math.pi) % (2 * math.pi) - math.pi
        look = out + math.copysign(math.radians(42), bend)
        lie = 0.0 if math.cos(look) > 0 else math.pi
        tx, ty = cx + 1.75 * unit * math.cos(look), cy + 1.75 * unit * math.sin(look)
        best = None
        for flip in (1, -1):
            shape = {i: (free[i][0] - free[tip][0], flip * (free[i][1] - free[tip][1])) for i in atoms}
            turn = lie - math.atan2(shape[inner][1], shape[inner][0])
            for tilt in (0, 15, -15, 30, -30, 45, -45):
                th = turn + math.radians(tilt)
                spot = {i: (tx + math.cos(th) * x - math.sin(th) * y, ty + math.sin(th) * x + math.cos(th) * y) for i, (x, y) in shape.items()}
                room = min(math.dist(p, q) for i, p in spot.items() if i != tip for q in pos.values())
                tall = max(p[1] for p in [*spot.values(), *pos.values()]) - min(p[1] for p in [*spot.values(), *pos.values()])
                cost = 5 * max(0.0, 1.5 * unit - room) + tall / unit + abs(tilt) / 60
                if best is None or cost < best[0]:
                    best = (cost, spot)
        return {**pos, **best[1]}

    def hold_still(self, start: dict, after: Chem.Mol, c: int, h: int) -> dict:
        """The ring, its group and what leaves all stay where they were, so three attacks can be compared at a glance:
        only the attacked carbon's H and halogen take new places."""
        out = dict(start)
        ring = next(f for f in ({self.W.mapno(after.GetAtomWithIdx(i)) for i in f} for f in Chem.GetMolFrags(after, asMols=False, sanitizeFrags=False)) if c in f)
        x, y = start[c]
        unit = math.dist(start[self.r[0]], start[self.r[1]])
        th = math.atan2(y, x)
        hal = next(self.W.mapno(a) for a in after.GetAtoms() if self.W.mapno(a) in ring and a.GetSymbol() == self.x)
        # The halogen goes on the side away from the group, where there is paper for its lone pairs.
        side = math.radians(-33 if x > 0.1 else 33)
        for atom, turn, far in ((hal, side, 1.1), (h, -side, 0.85)):
            out[atom] = (x + far * unit * math.cos(th + turn), y + far * unit * math.sin(th + turn))
        # What leaves slides straight out to the side until it stands clear of the new bond.
        gone = [i for i in out if i not in ring]
        away = math.copysign(0.1 * unit, sum(out[i][0] for i in gone))
        while min(math.dist(out[i], out[j]) for i in gone for j in ring if j in out) < 1.6 * unit:
            for i in gone:
                out[i] = (out[i][0] + away, out[i][1])
        return out

    def h_place(self, shown: set[int], c: int) -> dict:
        """The H on the attacked carbon points straight out from the ring's middle before the attack."""
        x, y = self.pos[c]
        n = math.hypot(x, y)
        far = 1 + 0.85 * math.dist(self.pos[self.r[0]], self.pos[self.r[1]]) / n
        return {h: (x * far, y * far) for h in shown}

    def form(self, m: Chem.Mol, shown: set[int], pos: dict) -> dict:
        plus = self.charged(m, 1)
        self.check(len(plus) == 1, "each form has one plus")
        species = next(s for s in self.W.gen_species(m, shown, pos, set()) if any(a["id"] == f"a{self.r[0]}" for a in s["atoms"]))
        return {"species": species, "plus": f"a{plus[0]}", "octets": self.full(m),
                "decides": plus[0] == self.r[0] if self.acyl else self.full(m)}

    # --- crowding -----------------------------------------------------------------------------------------------

    def crowd(self, site: str) -> dict:
        """The product with the halogen at this place: RDKit's lowest MMFF shape, laid flat on the ring's own plane."""
        smi = {("ortho", True): "CC(=O)c1ccccc1{}", ("para", True): "CC(=O)c1ccc({})cc1", ("meta", True): "CC(=O)c1cccc({})c1",
               ("ortho", False): "COc1ccccc1{}", ("para", False): "COc1ccc({})cc1", ("meta", False): "COc1cccc({})c1"}[(site, self.acyl)].format(self.x)
        m = Chem.AddHs(Chem.MolFromSmiles(smi))
        ids = list(AllChem.EmbedMultipleConfs(m, 40, randomSeed=self.G.MODEL_SEED))
        done = AllChem.MMFFOptimizeMoleculeConfs(m, maxIters=5000)
        best = min(ids, key=lambda i: done[i][1])
        pts = m.GetConformer(best).GetPositions()
        ring = list(m.GetSubstructMatch(Chem.MolFromSmarts("c1(-[C,O])ccccc1")))
        ipso, ring = ring[0], [ring[0], *ring[2:]]
        hal = next(a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == self.x)
        mid = pts[ring].mean(axis=0)
        up = pts[ipso] - mid
        up = up / (up @ up) ** 0.5
        side = pts[ring[1]] - mid
        side = side - (side @ up) * up
        side = side / (side @ side) ** 0.5
        flat = {a.GetIdx(): ((pts[a.GetIdx()] - mid) @ side / AROMATIC_CC, (pts[a.GetIdx()] - mid) @ up / AROMATIC_CC) for a in m.GetAtoms()}
        if flat[hal][0] < 0:
            flat = {i: (-x, y) for i, (x, y) in flat.items()}
        table = Chem.GetPeriodicTable()
        group = [a.GetIdx() for a in m.GetAtoms() if a.GetAtomicNum() > 1 and a.GetIdx() not in ring and a.GetIdx() != hal]
        far = lambda i, j: float(((pts[i] - pts[j]) @ (pts[i] - pts[j])) ** 0.5)  # noqa: E731
        size = lambda i: table.GetRvdw(m.GetAtomWithIdx(i).GetAtomicNum())  # noqa: E731
        near = min(group, key=lambda i: far(i, hal) - size(i) - size(hal))
        Chem.Kekulize(m, clearAromaticFlags=True)
        for a in m.GetAtoms():
            a.SetIntProp("mapno", a.GetIdx() + 1)
        species = self.W.gen_species(m, set(), {i + 1: (float(p[0]), float(p[1])) for i, p in flat.items()}, set())
        self.check(len(species) == 1, "a product is one molecule")
        return {"site": site, "species": species[0],
                "space": [{"atom": f"a{i + 1}", "r": round(size(i) / AROMATIC_CC, 2)} for i in [*group, hal]],
                "gap": {"a": f"a{near + 1}", "b": f"a{hal + 1}", "near": "the C=O carbon" if any(b.GetBondTypeAsDouble() == 2 and b.GetOtherAtom(m.GetAtomWithIdx(near)).GetSymbol() == "O" for b in m.GetAtomWithIdx(near).GetBonds()) else m.GetAtomWithIdx(near).GetSymbol(), "apart": round(far(near, hal), 1),
                        "touch": round(size(near) + size(hal), 1)}}

    def build(self) -> dict:
        crowd = [self.crowd(s) for s in (("ortho", "meta") if self.acyl else ("ortho", "para"))]
        tight, loose = (c["gap"] for c in crowd)
        self.check(tight["touch"] - tight["apart"] > 0 and loose["apart"] > loose["touch"], "ortho is squeezed and the other place is not")
        if self.acyl:
            rule = "C=O sends Cl meta because of charge: only the meta ion keeps its plus away from the δ+ carbon. All three are slower than on benzene."
            line = "Crowding is a small extra cost at ortho. It can't be the reason for meta, because para has just as much room and still loses."
        else:
            rule = "OCH₃ sends Br ortho and para because O can share a lone pair with those two ions. Between the two, room decides."
            line = "O helps both ortho and para. At ortho Br has to squeeze in beside O, so para is the main product, even with two ortho carbons."
        return {
            "id": self.eid, "attack": 1, "group": self.group, "halogen": self.x, "acyl": self.acyl,
            "watch": f"a{self.r[0]}", **({"delta": {"pos": f"a{self.arm}", "neg": f"a{self.o}"}} if self.acyl else {}),
            "places": {f"a{i}": p for i, p in self.place.items()},
            "ground": self.ground(), "sites": [self.site(s) for s in SITES],
            "rule": self.G.text(rule, f"{self.eid} rule"), "crowd": crowd, "crowdLine": self.G.text(line, f"{self.eid} crowd line"),
        }


def why_files(G) -> list[tuple]:
    """The view's two files: its data, and a few bytes saying which step of which reaction it explains, so the sandbox
    can offer the button without loading the data."""
    rows = [Why(G, "eas-chlorination-acetophenone", "CC(=O)c1ccccc1", "Cl", True).build(),
            Why(G, "eas-bromination-anisole", "COc1ccccc1", "Br", False).build()]
    head = "// GENERATED by scripts/gen_mechanisms.py (scripts/mech_eas_sub.py). Do not edit; rerun the script.\n"
    dump = lambda v: json.dumps(v, separators=(",", ":"), ensure_ascii=False)  # noqa: E731
    out = G.ROOT / "src" / "game" / "sandbox" / "why"
    return [
        (out / "why.generated.ts", head + 'import type { WhyReaction } from "./whyTypes";\n\n' + f"export const WHY: readonly WhyReaction[] = {dump(rows)};\n"),
        (out / "why.index.generated.ts", head + "/** The step (from 0) whose place on the ring each reaction explains. */\n"
         + f"export const WHY_STEP: Readonly<Record<string, number>> = {dump({r['id']: r['attack'] for r in rows})};\n"),
    ]
