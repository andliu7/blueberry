<p align="center">
  <img src="public/icon-192.png" width="96" alt="Bloom, the Blueberry mascot: a small smiling blueberry">
</p>

<h1 align="center">Blueberry</h1>

<p align="center">
  Learn organic chemistry by moving the electrons yourself.
</p>

<p align="center">
  <a href="https://andliu7.github.io/blueberry/"><b>Open Blueberry</b></a> ·
  <a href="https://andliu7.github.io/blueberry/#/app/sandbox">Try a reaction</a> ·
  <a href="https://github.com/andliu7/blueberry/issues">Tell me what's broken</a>
</p>

<p align="center">
  <img src=".github/readme/draw-the-arrows.gif" width="480" alt="Drawing a mechanism: a lone pair is dragged from cyanide to the carbon, then the carbon-bromine bond is dragged onto bromine, and each drag becomes a curved arrow">
</p>

Hi! I'm Andrew, a final-year Computer Science major on the Pre-Dental track at the University of Maryland. I built the first piece of Blueberry while I was taking orgo. It was one page of flashcards for a Grignard lab exam, so I could quiz myself on the bus.

Then I kept going. Classmates told me what they wanted, I added it, and now it's a full Organic Chemistry II course with a blueberry who cheers for you. His name is Bloom.

Just like the fruit, the lessons are small, sweet, and meant to be picked up a handful at a time.

## What you can do in it

**Drag the electrons.** Grab a lone pair or a bond, pull it where you think it goes, and it turns into a curved arrow. If the step is wrong, Blueberry tells you why that atom wouldn't take it. There are 76 reactions to draw so far, and you can watch most of them play out first.

**Follow the path.** Short lessons run from a review of the basics through aromatic rings, alcohols, spectra, carbonyls and enolates, with about 2,000 questions along the way. Every wrong answer comes with a reason.

**Look things up without leaving.** There's a periodic table, an NMR and IR reference, a glossary, a pKa table you can set to your own professor's numbers, and a reaction search.

**Actually sit down and study.** Flashcards come back right before you'd forget them. The focus timer has rain or a crackling fire if you want some company.

<p align="center">
  <img src=".github/readme/screens.webp" width="100%" alt="Four phone screens: the lesson path, a molecule introduced before its reaction, a unit guidebook, and the focus timer">
</p>

You can play as a guest, and everything on the site today is free.

## Is the chemistry right?

A study app that teaches you the wrong arrow is worse than no app, so nothing is drawn from memory. [RDKit](https://www.rdkit.org), an open-source chemistry toolkit, works out the molecules, charges and products, and scripts check each question before it goes in. A PhD chemist on the team is also reading through the course. That review isn't finished yet, and Units 11, 14 and 15 are still being written.

If you catch a mistake, please [open an issue](https://github.com/andliu7/blueberry/issues) or tap **Rate Blueberry** in the app's menu. A photo of your textbook page helps a lot.

## I'd love your help

You don't have to write code.

If you're taking orgo, play one lesson and tell me where you got confused. That helps the most. If you teach or tutor it, I'd like to hear what your students always get wrong. And if you do write code, the [developer guide](documentation/DEVELOPING.md) will get you running.

A star helps other students find this, so if Blueberry got you through a problem set, I'd really appreciate one!

## Run it yourself

You'll need Node 22.

```bash
git clone https://github.com/andliu7/blueberry.git
cd blueberry
npm install
npm run build:packages
npm run dev
```

Then open http://localhost:5173. It works without any keys or accounts. A few tests redo the chemistry from scratch, so those need Python with RDKit too.

It's built with React, TypeScript, Vite, Tailwind and Supabase. If you like that sort of thing, I kept a [log of every bug and what it turned out to be](documentation/HOW-IT-WAS-BUILT.md).

## The small print

There's no open-source license yet, so please ask before reusing the code or the lessons. Blueberry is a student project. The University of Maryland doesn't run it or endorse it.

Thanks for checking it out. I really hope you take something valuable away from it that goes far beyond organic chemistry memorization!

Andrew
