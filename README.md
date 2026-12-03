# Gene → Protein

An interactive study game for BIOL&160 Chapters 9–10: DNA structure and replication, transcription, translation, and mutations. You play your way from DNA in the nucleus to a finished protein in the cytoplasm.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install      # once
npm run dev      # then open the http://localhost:5173 link it prints
npm test         # run the biology tests
npm run build    # make static files in dist/ (open with any web server)
```

## Stations

| # | Station | Status |
|---|---------|--------|
| 1 | Nucleotide builder: assemble a nucleotide, number the sugar carbons, DNA → RNA swap, sort purines/pyrimidines | ready |
| 2 | Double helix: pair bases, label 5′/3′ ends, Chargaff puzzles | ready |
| 3 | Replication factory: find the origin, enzymes in order, leading strand, Okazaki fragments, primers, ligase, semiconservative daughters | ready |
| 4 | Transcription: template strand, promoter, build mRNA, flip rounds | ready |
| 5 | Splice shop: 5′ cap, poly-A tail, cut introns, UTRs, alternative splicing, nuclear pore | ready |
| 6 | Ribosome: find AUG, tRNA anticodons, peptide bonds, release factor | ready |
| 7 | Mutation lab: THE CAT ATE THE RAT, make each mutation type, sickle-cell, name that mutation | ready |
| 8 | Exam mode: timed or practice, mixed questions, weak-topic review | ready |

Controls: drag bases, or tap a slot then a base, or press the A/T/G/C/U keys.

All biology (pairing, transcription, the codon table, translation, mutation types, random problems) lives in `src/bio.ts` and is tested in `src/bio.test.ts`. Every answer the game checks comes from there. Progress is saved in your browser.
