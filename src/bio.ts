// All biology logic for Gene to Protein. Pure functions only: no DOM, no storage.
// Every answer the game checks is computed here.

export type DNABase = "A" | "T" | "G" | "C";
export type RNABase = "A" | "U" | "G" | "C";
export type Base = DNABase | "U";
/** Which end a strand is written from, left to right: "5" means 5′→3′. */
export type End = "5" | "3";

export const DNA_BASES: DNABase[] = ["A", "T", "G", "C"];
export const RNA_BASES: RNABase[] = ["A", "U", "G", "C"];
export const PURINES: Base[] = ["A", "G"];
export const PYRIMIDINES: Base[] = ["C", "T", "U"];

export const isPurine = (b: string) => b === "A" || b === "G";
export const isPyrimidine = (b: string) => b === "C" || b === "T" || b === "U";
export const ringCount = (b: string) => (isPurine(b) ? 2 : isPyrimidine(b) ? 1 : 0);

const clean = (s: string) => s.toUpperCase().replace(/[^ACGTU]/g, "");

// ---------- pairing ----------

/** DNA partner base (A–T, G–C). */
export function pairDNA(b: string): DNABase {
  const m: Record<string, DNABase> = { A: "T", T: "A", G: "C", C: "G", U: "A" };
  const r = m[b.toUpperCase()];
  if (!r) throw new Error(`Not a base: ${b}`);
  return r;
}

/** RNA base made against a DNA template base during transcription (A→U, T→A, G→C, C→G). */
export function rnaFor(templateBase: string): RNABase {
  const m: Record<string, RNABase> = { A: "U", T: "A", G: "C", C: "G" };
  const r = m[templateBase.toUpperCase()];
  if (!r) throw new Error(`Not a DNA base: ${templateBase}`);
  return r;
}

/** RNA–RNA partner (codon/anticodon): A–U, G–C. */
export function pairRNA(b: string): RNABase {
  const m: Record<string, RNABase> = { A: "U", U: "A", G: "C", C: "G" };
  const r = m[b.toUpperCase()];
  if (!r) throw new Error(`Not an RNA base: ${b}`);
  return r;
}

/** Hydrogen bonds between two bases, 0 if they don't pair. */
export function hydrogenBonds(a: string, b: string): number {
  const pair = [a.toUpperCase(), b.toUpperCase()].sort().join("");
  if (pair === "AT" || pair === "AU") return 2;
  if (pair === "CG") return 3;
  return 0;
}

export const pairs = (a: string, b: string) => hydrogenBonds(a, b) > 0;

// ---------- strands ----------

export const reverse = (s: string) => [...s].reverse().join("");

/** Partner strand written base-by-base underneath (so it runs the opposite direction). */
export function complementDNA(seq: string): string {
  return [...clean(seq)].map(pairDNA).join("");
}

/** The partner strand's ends, written under a strand whose left end is `leftEnd`. */
export const partnerLeftEnd = (leftEnd: End): End => (leftEnd === "5" ? "3" : "5");

/** A strand rewritten 5′→3′. */
export const to5to3 = (seq: string, writtenFrom: End) => (writtenFrom === "5" ? clean(seq) : reverse(clean(seq)));

// ---------- transcription ----------

/** mRNA (5′→3′) made from a DNA template strand written from `writtenFrom`. */
export function transcribeTemplate(template: string, writtenFrom: End): string {
  const aligned = [...clean(template)].map(rnaFor).join(""); // pairs base-by-base, antiparallel
  // Written 3′→5′: the aligned RNA already reads 5′→3′. Written 5′→3′: flip it.
  return writtenFrom === "3" ? aligned : reverse(aligned);
}

/** mRNA (5′→3′) from the coding (non-template) strand: same sequence with U for T. */
export function transcribeCoding(coding: string, writtenFrom: End = "5"): string {
  return to5to3(coding, writtenFrom).replace(/T/g, "U");
}

/** The coding strand (5′→3′) that matches an mRNA: same sequence with T for U. */
export const codingFromMRNA = (mrna: string) => clean(mrna).replace(/U/g, "T");

/** The template strand written 3′→5′ for an mRNA (lined up under it). */
export const templateFromMRNA = (mrna: string) => [...clean(mrna)].map((b) => pairDNA(b)).join("");

// ---------- genetic code ----------

// Standard genetic code (NCBI table 1), built from the classic compact form.
const AAS = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
const ORDER = "UCAG";
export const CODON_TABLE: Record<string, string> = {};
for (let i = 0; i < 64; i++) {
  const codon = ORDER[Math.floor(i / 16)] + ORDER[Math.floor(i / 4) % 4] + ORDER[i % 4];
  CODON_TABLE[codon] = AAS[i];
}

export const AMINO_ACIDS: Record<string, { abbr: string; name: string }> = {
  A: { abbr: "Ala", name: "Alanine" }, R: { abbr: "Arg", name: "Arginine" }, N: { abbr: "Asn", name: "Asparagine" },
  D: { abbr: "Asp", name: "Aspartic acid" }, C: { abbr: "Cys", name: "Cysteine" }, Q: { abbr: "Gln", name: "Glutamine" },
  E: { abbr: "Glu", name: "Glutamic acid" }, G: { abbr: "Gly", name: "Glycine" }, H: { abbr: "His", name: "Histidine" },
  I: { abbr: "Ile", name: "Isoleucine" }, L: { abbr: "Leu", name: "Leucine" }, K: { abbr: "Lys", name: "Lysine" },
  M: { abbr: "Met", name: "Methionine" }, F: { abbr: "Phe", name: "Phenylalanine" }, P: { abbr: "Pro", name: "Proline" },
  S: { abbr: "Ser", name: "Serine" }, T: { abbr: "Thr", name: "Threonine" }, W: { abbr: "Trp", name: "Tryptophan" },
  Y: { abbr: "Tyr", name: "Tyrosine" }, V: { abbr: "Val", name: "Valine" }, "*": { abbr: "stop", name: "Stop" },
};

export const STOP_CODONS = ["UAA", "UAG", "UGA"];
export const START_CODON = "AUG";
export const isStop = (codon: string) => CODON_TABLE[clean(codon).replace(/T/g, "U")] === "*";

/** Amino acid for a codon as a 3-letter abbreviation ("Met", "stop"). */
export function codonToAA(codon: string): string {
  const c = clean(codon).replace(/T/g, "U");
  const one = CODON_TABLE[c];
  if (!one) throw new Error(`Not a codon: ${codon}`);
  return AMINO_ACIDS[one].abbr;
}

/** Anticodon for a codon, written 3′→5′ so it lines up under the codon. */
export const anticodon = (codon: string) => [...clean(codon).replace(/T/g, "U")].map(pairRNA).join("");

export const codons = (rna: string) => (clean(rna).replace(/T/g, "U").match(/.{1,3}/g) ?? []).filter((c) => c.length === 3);

export interface Translation {
  /** Index of the A of the first AUG, or -1. */
  start: number;
  codons: string[];
  /** 3-letter amino acids, ending with "stop" when a stop codon was reached. */
  aminoAcids: string[];
  /** True when a stop codon ended translation. */
  stopped: boolean;
}

/** Translate mRNA: start at the first AUG, read 5′→3′ in triplets, stop at the first stop codon. */
export function translate(mrna: string): Translation {
  const rna = clean(mrna).replace(/T/g, "U");
  const start = rna.indexOf(START_CODON);
  if (start < 0) return { start: -1, codons: [], aminoAcids: [], stopped: false };
  const out: Translation = { start, codons: [], aminoAcids: [], stopped: false };
  for (let i = start; i + 3 <= rna.length; i += 3) {
    const c = rna.slice(i, i + 3);
    out.codons.push(c);
    out.aminoAcids.push(codonToAA(c));
    if (isStop(c)) { out.stopped = true; break; }
  }
  return out;
}

/** Translate codon by codon from the first base (no start search), stopping at a stop codon. */
export function translateFrame(rna: string): string[] {
  const aas: string[] = [];
  for (const c of codons(rna)) {
    aas.push(codonToAA(c));
    if (isStop(c)) break;
  }
  return aas;
}

export const proteinString = (aas: string[]) => aas.join("-");

// ---------- mutations ----------

export type MutationType = "silent" | "missense" | "nonsense" | "frameshift" | "in-frame insertion" | "in-frame deletion";

export interface MutationResult {
  type: MutationType;
  before: string[];
  after: string[];
  /** First codon index whose amino acid changed, or -1. */
  firstChange: number;
}

/** Classify a mutation by comparing two reading frames (DNA coding strand or mRNA, starting at the start codon). */
export function classifyMutation(original: string, mutated: string): MutationResult {
  const a = clean(original).replace(/T/g, "U");
  const b = clean(mutated).replace(/T/g, "U");
  const before = translateFrame(a);
  const after = translateFrame(b);
  const firstChange = before.findIndex((aa, i) => after[i] !== aa);
  const diff = b.length - a.length;
  let type: MutationType;
  if (diff % 3 !== 0) type = "frameshift";
  else if (diff > 0) type = "in-frame insertion";
  else if (diff < 0) type = "in-frame deletion";
  else {
    const changed = before.map((aa, i) => [aa, after[i]] as const).filter(([x, y]) => x !== y);
    if (changed.length === 0) type = "silent";
    else if (changed.some(([x, y]) => y === "stop" && x !== "stop")) type = "nonsense";
    else type = "missense";
  }
  return { type, before, after, firstChange };
}

export const substitute = (seq: string, i: number, base: string) => seq.slice(0, i) + base + seq.slice(i + 1);
export const insertAt = (seq: string, i: number, bases: string) => seq.slice(0, i) + bases + seq.slice(i);
export const deleteAt = (seq: string, i: number, n = 1) => seq.slice(0, i) + seq.slice(i + n);

/** Regroup letters into 3-letter "codons" (for the THE CAT ATE THE RAT analogy). */
export function regroupTriplets(text: string): string[] {
  const letters = text.replace(/\s+/g, "");
  return letters.match(/.{1,3}/g) ?? [];
}

// ---------- DNA composition ----------

/** Chargaff's rule: in double-stranded DNA, %A = %T and %G = %C. */
export function chargaff(percentA: number): { A: number; T: number; G: number; C: number } {
  if (percentA < 0 || percentA > 50) throw new Error("%A must be between 0 and 50");
  const gc = (100 - 2 * percentA) / 2;
  return { A: percentA, T: percentA, G: gc, C: gc };
}

/** Chargaff from any one base's percentage. */
export function chargaffFrom(base: DNABase, percent: number) {
  const a = base === "A" || base === "T" ? percent : (100 - 2 * percent) / 2;
  return chargaff(a);
}

// ---------- random sequences ----------

/** Small seeded random number generator (mulberry32) so rounds can be replayed. */
export function rng(seed = Date.now()): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

export function randomDNA(r: () => number, length: number): string {
  return Array.from({ length }, () => pick(r, DNA_BASES)).join("");
}

const SENSE_CODONS = Object.keys(CODON_TABLE).filter((c) => !isStop(c));

/** A random open reading frame as mRNA: AUG, `senseCodons` sense codons, then a stop. */
export function randomORF(r: () => number, senseCodons: number): string {
  return "AUG" + Array.from({ length: senseCodons }, () => pick(r, SENSE_CODONS)).join("") + pick(r, STOP_CODONS);
}

/** Random RNA with no AUG anywhere (for a 5′ UTR that can't contain a false start). */
export function randomUTR(r: () => number, length: number): string {
  for (;;) {
    const s = Array.from({ length }, () => pick(r, RNA_BASES)).join("");
    // the first AUG must be the start codon that follows, not one inside (or across the end of) the UTR
    if ((s + "AUG").indexOf("AUG") === s.length) return s;
  }
}

/** A full mRNA: 5′ UTR (no AUG), ORF, 3′ UTR. Returns the parts and where the ORF starts. */
export function randomMRNA(r: () => number, opts: { utr5?: number; senseCodons?: number; utr3?: number } = {}) {
  const utr5 = randomUTR(r, opts.utr5 ?? 6);
  const orf = randomORF(r, opts.senseCodons ?? 4);
  const utr3 = Array.from({ length: opts.utr3 ?? 4 }, () => pick(r, RNA_BASES)).join("");
  return { mrna: utr5 + orf + utr3, utr5, orf, utr3, start: utr5.length };
}

/** A random transcription problem: the template strand for a gene, written from either end. */
export function randomTranscription(r: () => number, opts: { senseCodons?: number; writtenFrom?: End } = {}) {
  const orf = randomORF(r, opts.senseCodons ?? 3);
  const writtenFrom: End = opts.writtenFrom ?? (r() < 0.5 ? "3" : "5");
  const template3to5 = templateFromMRNA(orf);
  const template = writtenFrom === "3" ? template3to5 : reverse(template3to5);
  return { template, writtenFrom, mrna: transcribeTemplate(template, writtenFrom), coding: codingFromMRNA(orf) };
}

/** Make a mutation of the requested type in a coding sequence (from its start codon).
 *  Tries every eligible change in random order; returns null if the gene can't have that type
 *  (e.g. no codon is one base away from a stop, so no nonsense mutation is possible). */
export function makeMutation(r: () => number, orf: string, type: Exclude<MutationType, "in-frame insertion" | "in-frame deletion">) {
  const seq = clean(orf).replace(/T/g, "U");
  const n = codons(seq).length;
  const candidates: string[] = [];
  // never touch the start codon (index 0) or the final stop codon
  for (let pos = 3; pos < (n - 1) * 3; pos++) {
    if (type === "frameshift") {
      candidates.push(deleteAt(seq, pos, 1));
      for (const b of RNA_BASES) candidates.push(insertAt(seq, pos, b));
    } else {
      for (const b of RNA_BASES) if (b !== seq[pos]) candidates.push(substitute(seq, pos, b));
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) { // shuffle
    const j = Math.floor(r() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const mutated of candidates) {
    const res = classifyMutation(seq, mutated);
    if (res.type === type) return { original: seq, mutated, ...res };
  }
  return null;
}

// ---------- nucleotides ----------

/** What sits on each carbon of the sugar in a nucleotide. */
export function carbonGroup(carbon: 1 | 2 | 3 | 4 | 5, kind: "DNA" | "RNA"): string {
  switch (carbon) {
    case 1: return "base";
    case 2: return kind === "DNA" ? "H" : "OH";
    case 3: return "OH";
    case 4: return "ring carbon (bonded to the 5′ carbon)";
    case 5: return "phosphate";
  }
}
export const sugarName = (kind: "DNA" | "RNA") => (kind === "DNA" ? "deoxyribose" : "ribose");

// ---------- replication ----------

/** New DNA strand built on a template, position by position (A–T, G–C). */
export const newStrand = (template: string) => complementDNA(template);
/** RNA primer laid down by primase on a stretch of template, position by position. */
export const primerFor = (template: string) => [...clean(template)].map(rnaFor).join("");

// ---------- RNA processing ----------

export interface Segment { kind: "exon" | "intron"; seq: string }

/** Remove introns and join exons. `skipExons` lists exon numbers (0-based, counting exons only) left out by alternative splicing. */
export function splice(segments: Segment[], skipExons: number[] = []): string {
  let e = -1;
  return segments.filter((s) => s.kind === "exon" && !skipExons.includes(++e)).map((s) => s.seq).join("");
}

/** A random 4-exon gene (as pre-mRNA) whose exons stay in frame, so skipping exon 3 still makes a protein. */
export function randomGene(r: () => number) {
  const utr5 = randomUTR(r, 4);
  const cs = codons(randomORF(r, 7)); // AUG + 7 sense + stop = 9 codons
  const utr3 = Array.from({ length: 3 }, () => pick(r, RNA_BASES)).join("");
  const intron = () => "GU" + Array.from({ length: 4 }, () => pick(r, RNA_BASES)).join("") + "AG";
  const exons = [utr5 + cs[0] + cs[1], cs[2] + cs[3], cs[4] + cs[5], cs[6] + cs[7] + cs[8] + utr3];
  const segments: Segment[] = [];
  exons.forEach((seq, i) => { segments.push({ kind: "exon", seq }); if (i < exons.length - 1) segments.push({ kind: "intron", seq: intron() }); });
  return { segments, utr5, utr3, codingStart: utr5.length };
}
