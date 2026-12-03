import { describe, expect, it } from "vitest";
import * as B from "./bio";

const protein = (mrna: string) => B.proteinString(B.translate(mrna).aminoAcids);

describe("required exam cases", () => {
  it("template written 3′→5′: 3′-TACGGATTCACT-5′ → 5′-AUGCCUAAGUGA-3′ → Met-Pro-Lys-stop", () => {
    const mrna = B.transcribeTemplate("TACGGATTCACT", "3");
    expect(mrna).toBe("AUGCCUAAGUGA");
    expect(protein(mrna)).toBe("Met-Pro-Lys-stop");
  });

  it("template written 5′→3′: 5′-TCATTTGTGCCACAT-3′ → 5′-AUGUGGCACAAAUGA-3′ → Met-Trp-His-Lys-stop", () => {
    const mrna = B.transcribeTemplate("TCATTTGTGCCACAT", "5");
    expect(mrna).toBe("AUGUGGCACAAAUGA");
    expect(protein(mrna)).toBe("Met-Trp-His-Lys-stop");
  });

  it("transcribing from the coding strand: same sequence, U for T", () => {
    expect(B.transcribeCoding("ATGCCTAAGTGA", "5")).toBe("AUGCCUAAGUGA");
    // coding strand written 3′→5′ gets flipped first
    expect(B.transcribeCoding("AGTGAATCCGTA", "3")).toBe("AUGCCUAAGUGA");
    // coding and template give the same mRNA
    const template = B.complementDNA("ATGCCTAAGTGA"); // lined up under the coding strand: 3′→5′
    expect(B.transcribeTemplate(template, "3")).toBe(B.transcribeCoding("ATGCCTAAGTGA"));
  });

  it("translation starts at the first AUG and stops at the first stop: 5′-GCCAUGGAGCCUUGGUGAAC-3′", () => {
    const t = B.translate("GCCAUGGAGCCUUGGUGAAC");
    expect(t.start).toBe(3);
    expect(t.codons).toEqual(["AUG", "GAG", "CCU", "UGG", "UGA"]);
    expect(B.proteinString(t.aminoAcids)).toBe("Met-Glu-Pro-Trp-stop");
    expect(t.stopped).toBe(true);
  });
});

describe("standard genetic code", () => {
  // Typed out independently, by amino acid, so it checks the table rather than repeating it.
  const CODE: Record<string, string[]> = {
    Phe: ["UUU", "UUC"], Leu: ["UUA", "UUG", "CUU", "CUC", "CUA", "CUG"], Ile: ["AUU", "AUC", "AUA"],
    Met: ["AUG"], Val: ["GUU", "GUC", "GUA", "GUG"], Ser: ["UCU", "UCC", "UCA", "UCG", "AGU", "AGC"],
    Pro: ["CCU", "CCC", "CCA", "CCG"], Thr: ["ACU", "ACC", "ACA", "ACG"], Ala: ["GCU", "GCC", "GCA", "GCG"],
    Tyr: ["UAU", "UAC"], stop: ["UAA", "UAG", "UGA"], His: ["CAU", "CAC"], Gln: ["CAA", "CAG"],
    Asn: ["AAU", "AAC"], Lys: ["AAA", "AAG"], Asp: ["GAU", "GAC"], Glu: ["GAA", "GAG"],
    Cys: ["UGU", "UGC"], Trp: ["UGG"], Arg: ["CGU", "CGC", "CGA", "CGG", "AGA", "AGG"],
    Gly: ["GGU", "GGC", "GGA", "GGG"],
  };

  it("all 64 codons match the standard code", () => {
    const listed = Object.entries(CODE).flatMap(([aa, cs]) => cs.map((c) => [c, aa] as const));
    expect(listed).toHaveLength(64);
    expect(new Set(listed.map(([c]) => c)).size).toBe(64);
    for (const [codon, aa] of listed) expect(B.codonToAA(codon), codon).toBe(aa);
    expect(Object.keys(B.CODON_TABLE)).toHaveLength(64);
  });

  it("61 sense codons, 3 stops, 20 amino acids", () => {
    const values = Object.values(B.CODON_TABLE);
    expect(values.filter((v) => v === "*")).toHaveLength(3);
    expect(new Set(values.filter((v) => v !== "*")).size).toBe(20);
    expect(B.STOP_CODONS.every(B.isStop)).toBe(true);
  });

  it("anticodons are written 3′→5′ under the codon", () => {
    expect(B.anticodon("AUG")).toBe("UAC");
    expect(B.anticodon("GAG")).toBe("CUC");
  });

  it("DNA codons are accepted (T read as U)", () => {
    expect(B.codonToAA("ATG")).toBe("Met");
  });
});

describe("mutations", () => {
  const gene = "AUGGAGCCUUGGAAAUGA"; // Met-Glu-Pro-Trp-Lys-stop

  it("silent: same amino acid", () => {
    expect(B.classifyMutation(gene, B.substitute(gene, 5, "A")).type).toBe("silent"); // GAG→GAA, Glu→Glu
  });
  it("missense: different amino acid (sickle cell GAG→GUG, Glu→Val)", () => {
    const r = B.classifyMutation(gene, B.substitute(gene, 4, "U"));
    expect(r.type).toBe("missense");
    expect(r.before[1]).toBe("Glu");
    expect(r.after[1]).toBe("Val");
    // works on the DNA coding strand too (GAG→GTG)
    expect(B.classifyMutation("ATGGAGTAA", "ATGGTGTAA").type).toBe("missense");
  });
  it("nonsense: codon becomes a stop, protein cut short", () => {
    const r = B.classifyMutation(gene, B.substitute(gene, 11, "A")); // UGG→UGA
    expect(r.type).toBe("nonsense");
    expect(B.proteinString(r.after)).toBe("Met-Glu-Pro-stop");
  });
  it("frameshift: insertion or deletion not a multiple of 3", () => {
    expect(B.classifyMutation(gene, B.insertAt(gene, 4, "C")).type).toBe("frameshift");
    expect(B.classifyMutation(gene, B.deleteAt(gene, 4, 1)).type).toBe("frameshift");
    expect(B.classifyMutation(gene, B.deleteAt(gene, 4, 2)).type).toBe("frameshift");
  });
  it("in-frame: exactly 3 bases adds or removes one amino acid", () => {
    const ins = B.classifyMutation(gene, B.insertAt(gene, 3, "GGC"));
    expect(ins.type).toBe("in-frame insertion");
    expect(ins.after.length).toBe(ins.before.length + 1);
    const del = B.classifyMutation(gene, B.deleteAt(gene, 3, 3));
    expect(del.type).toBe("in-frame deletion");
    expect(del.after.length).toBe(del.before.length - 1);
  });
  it("makeMutation produces each requested type, or null when impossible", () => {
    const r = B.rng(7);
    for (const type of ["silent", "missense", "nonsense", "frameshift"] as const) {
      let made = 0;
      for (let k = 0; k < 30; k++) {
        const m = B.makeMutation(r, B.randomORF(r, 6), type);
        if (m) { expect(m.type).toBe(type); made++; }
      }
      expect(made).toBeGreaterThan(10);
    }
    // no codon here is one base from a stop, so nonsense is impossible
    expect(B.makeMutation(r, "AUGCAUUCCCCAACCAAUGACUAA", "nonsense")).toBeNull();
  });
  it("THE CAT ATE THE RAT regroups after a deletion", () => {
    const words = B.regroupTriplets("THE CAT ATE THE RAT");
    expect(words).toEqual(["THE", "CAT", "ATE", "THE", "RAT"]);
    expect(B.regroupTriplets(B.deleteAt("THECATATETHERAT", 4, 1))).toEqual(["THE", "CTA", "TET", "HER", "AT"]);
  });
});

describe("structure and pairing", () => {
  it("base pairs and hydrogen bonds", () => {
    expect(B.pairDNA("A")).toBe("T");
    expect(B.pairDNA("G")).toBe("C");
    expect(B.hydrogenBonds("A", "T")).toBe(2);
    expect(B.hydrogenBonds("G", "C")).toBe(3);
    expect(B.hydrogenBonds("A", "U")).toBe(2);
    expect(B.hydrogenBonds("A", "C")).toBe(0);
  });
  it("purines have 2 rings, pyrimidines 1", () => {
    expect(["A", "G"].every(B.isPurine)).toBe(true);
    expect(["C", "T", "U"].every(B.isPyrimidine)).toBe(true);
    expect(B.ringCount("A")).toBe(2);
    expect(B.ringCount("T")).toBe(1);
  });
  it("complement strands run antiparallel", () => {
    expect(B.complementDNA("ATGC")).toBe("TACG");
    expect(B.partnerLeftEnd("5")).toBe("3");
  });
  it("Chargaff's rule", () => {
    expect(B.chargaff(30)).toEqual({ A: 30, T: 30, G: 20, C: 20 });
    expect(B.chargaff(15)).toEqual({ A: 15, T: 15, G: 35, C: 35 });
    expect(() => B.chargaff(60)).toThrow();
    expect(B.chargaffFrom("G", 30)).toEqual({ A: 20, T: 20, G: 30, C: 30 });
    expect(B.chargaffFrom("T", 12)).toEqual({ A: 12, T: 12, G: 38, C: 38 });
  });
});

describe("random generators", () => {
  it("random ORFs start with AUG, end with one stop and have no early stop", () => {
    const r = B.rng(1);
    for (let i = 0; i < 200; i++) {
      const orf = B.randomORF(r, 5);
      const t = B.translate(orf);
      expect(t.start).toBe(0);
      expect(t.codons.length).toBe(7);
      expect(t.stopped).toBe(true);
    }
  });
  it("random mRNAs start translating at the planned start codon", () => {
    const r = B.rng(2);
    for (let i = 0; i < 300; i++) {
      const m = B.randomMRNA(r, { utr5: 8 });
      expect(B.translate(m.mrna).start).toBe(m.start);
    }
  });
  it("random transcription problems round-trip from either orientation", () => {
    const r = B.rng(3);
    for (let i = 0; i < 100; i++) {
      const p = B.randomTranscription(r);
      expect(B.transcribeTemplate(p.template, p.writtenFrom)).toBe(p.mrna);
      expect(B.transcribeCoding(p.coding)).toBe(p.mrna);
    }
  });
  it("seeded generator repeats", () => {
    expect(B.randomDNA(B.rng(9), 12)).toBe(B.randomDNA(B.rng(9), 12));
  });
});

describe("phase 2 helpers", () => {
  it("nucleotide carbons", () => {
    expect(B.carbonGroup(1, "DNA")).toBe("base");
    expect(B.carbonGroup(2, "DNA")).toBe("H");
    expect(B.carbonGroup(2, "RNA")).toBe("OH");
    expect(B.carbonGroup(3, "DNA")).toBe("OH");
    expect(B.carbonGroup(5, "RNA")).toBe("phosphate");
    expect(B.sugarName("DNA")).toBe("deoxyribose");
  });
  it("replication strands and primers", () => {
    expect(B.newStrand("TACG")).toBe("ATGC");
    expect(B.primerFor("TACG")).toBe("AUGC");
  });
  it("splicing", () => {
    const segs: B.Segment[] = [{ kind: "exon", seq: "AUG" }, { kind: "intron", seq: "GUAAAG" }, { kind: "exon", seq: "GGG" }, { kind: "intron", seq: "GUCCAG" }, { kind: "exon", seq: "UAA" }];
    expect(B.splice(segs)).toBe("AUGGGGUAA");
    expect(B.splice(segs, [1])).toBe("AUGUAA");
    const r = B.rng(11);
    for (let i = 0; i < 200; i++) {
      const g = B.randomGene(r);
      const a = B.translate(B.splice(g.segments)), b = B.translate(B.splice(g.segments, [2]));
      expect(a.start).toBe(g.codingStart);
      expect(a.aminoAcids.length).toBe(9);
      expect(b.aminoAcids.length).toBe(7);
      expect(a.stopped && b.stopped).toBe(true);
      expect(g.segments.filter((s) => s.kind === "intron").every((s) => s.seq.startsWith("GU") && s.seq.endsWith("AG"))).toBe(true);
    }
  });
});
