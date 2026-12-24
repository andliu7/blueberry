RDKit for the web (MinimalLib), version 2026.09.3, from the npm package @rdkit/rdkit (BSD 3-Clause).
Copied here, not installed, so it never joins the app bundle: src/game/sandbox/scan/rdkit.ts fetches it only when the scan page runs a reaction.
To update: npm pack @rdkit/rdkit, then copy dist/RDKit_minimal.js and dist/RDKit_minimal.wasm over these two.
