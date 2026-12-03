import { useMemo, useState } from "react";
import * as B from "../bio";
import { BaseTile } from "../components/Base";
import { Draggable } from "../components/drag";
import type { LevelDef, PlayApi } from "../components/LevelShell";

export const spliceDef: LevelDef = {
  id: "splice", num: 5, title: "Splice shop", where: "Nucleus → nuclear pore",
  intro: [
    "In eukaryotes, the first RNA copy (pre-mRNA) gets processed before it leaves the nucleus.",
    "A 5′ cap (a modified G) goes on the front and a poly-A tail (about 50–250 A's) on the back. They protect the mRNA and help the ribosome bind.",
    "Introns (intervening sequences) are cut out by the spliceosome, and exons (expressed sequences) are joined together.",
    "Alternative splicing joins different exons, so one gene can make more than one protein. Then the mRNA exits through a nuclear pore.",
  ],
  art: <SpliceArt />,
};

function SpliceArt() {
  return (
    <svg viewBox="0 0 200 100" className="art">
      {[0, 1, 2].map((i) => <rect key={i} x={10 + i * 66} y="20" width="40" height="18" rx="5" className="exon-fill" />)}
      {[0, 1].map((i) => <path key={i} d={`M${50 + i * 66} 29 q13 -26 26 0`} className="intron-loop" />)}
      <path d="M100 48 v14 m-6 -6 l6 6 l6 -6" className="arrow" />
      <rect x="40" y="70" width="40" height="18" rx="5" className="exon-fill" /><rect x="80" y="70" width="40" height="18" rx="5" className="exon-fill" /><rect x="120" y="70" width="40" height="18" rx="5" className="exon-fill" />
      <circle cx="34" cy="79" r="6" className="cap-fill" /><text x="168" y="83" className="art-small left">AAAA</text>
    </svg>
  );
}

type Stage = "ends" | "cut" | "utr" | "alt" | "export";

const Seq = ({ seq }: { seq: string }) => <span className="seg-seq">{[...seq].map((b, i) => <BaseTile key={i} base={b} size="sm" />)}</span>;

export default function Splice({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [gene] = useState(() => B.randomGene(r));
  const segs = gene.segments;
  const [stage, setStage] = useState<Stage>("ends");
  const [ends, setEnds] = useState({ cap: false, tail: false });
  const [sel, setSel] = useState<"cap" | "tail" | null>(null);
  const [cut, setCut] = useState<number[]>([]);
  const mature = B.splice(segs);
  const full = B.translate(mature);
  const proteinA = full.aminoAcids.filter((x) => x !== "stop");
  const proteinB = B.translate(B.splice(segs, [2])).aminoAcids.filter((x) => x !== "stop");
  const codingEnd = full.start + full.codons.length * 3;
  const [skip, setSkip] = useState<number[]>([]);
  const [made, setMade] = useState<string[] | null>(null);

  const placeEnd = (what: "cap" | "tail", side: "5" | "3") => {
    setSel(null);
    if ((what === "cap" ? ends.cap : ends.tail)) return;
    if (what === "cap" && side === "3") { api.bad("The 5′ cap goes on the 5′ end, the front of the mRNA, where the ribosome first binds. It's a modified G nucleotide.", "processing"); return; }
    if (what === "tail" && side === "5") { api.bad("The poly-A tail (about 50–250 A's) goes on the 3′ end, the back of the mRNA.", "processing"); return; }
    const next = { ...ends, [what]: true };
    setEnds(next);
    api.good(what === "cap" ? "5′ cap added: a modified G that protects the mRNA and helps the ribosome find it." : "Poly-A tail added: a string of A's that protects the 3′ end from being broken down.");
    if (next.cap && next.tail) { setStage("cut"); api.info("Now the spliceosome: tap each intron to cut it out."); }
  };

  const tapSeg = (i: number) => {
    if (stage !== "cut" || cut.includes(i)) return;
    if (segs[i].kind === "exon") { api.bad("That's an exon (expressed sequence). Exons stay and are joined together; introns are removed.", "processing"); return; }
    const next = [...cut, i];
    setCut(next);
    api.good("Intron cut out! Introns start with GU and end with AG, which helps the spliceosome find them.");
    if (next.length === segs.filter((s) => s.kind === "intron").length) {
      api.good("All introns gone: exons joined into mature mRNA.", 15);
      setStage("utr");
      api.info("Which part of this mature mRNA will the ribosome actually translate? Tap it.");
    }
  };

  const tapRegion = (k: "utr5" | "cds" | "utr3") => {
    if (k === "cds") {
      api.good("Right: translation runs from the start codon AUG to the stop codon. The UTRs on either side are not translated.", 15);
      setStage("alt");
      api.info("Bonus: alternative splicing. Choose which exons to keep to make protein B.");
    } else api.bad(`That's the ${k === "utr5" ? "5′" : "3′"} untranslated region (UTR). It's part of the mRNA but isn't turned into protein. ${k === "utr5" ? "Translation starts at the first AUG." : "Translation ends at the stop codon."}`, "processing");
  };

  const doSplice = () => {
    const res = B.translate(B.splice(segs, skip));
    const prot = res.aminoAcids.filter((x) => x !== "stop");
    setMade(prot);
    if (res.start < 0) { api.bad("Without exon 1 there's no start codon (AUG), so no protein can be made.", "processing"); return; }
    if (prot.join("-") === proteinB.join("-")) {
      api.good("Protein B made! Same gene, different exons joined: that's alternative splicing. It's how ~20,000 human genes make many more proteins.", 20);
      setTimeout(() => { setStage("export"); api.info("Last step: send the mature mRNA out of the nucleus."); }, 600);
    } else if (prot.join("-") === proteinA.join("-")) api.bad("That's protein A again (all exons kept). Protein B is shorter: which exon's amino acids are missing?", "processing");
    else api.bad(`That joins exons into a different protein (${prot.join("-")}). Compare it with protein B and find which exon to skip.`, "processing");
  };

  const exportOut = () => { api.good("The mRNA leaves through a nuclear pore into the cytoplasm, where ribosomes will translate it.", 15); setTimeout(api.finish, 1200); };

  const hint = () => {
    const h: Record<Stage, string> = {
      ends: "Cap on the 5′ (left) end, poly-A tail on the 3′ (right) end.",
      cut: "Introns are the looped-out pieces that start with GU and end with AG.",
      utr: "The ribosome reads from AUG to a stop codon.",
      alt: "Protein B is missing 2 amino acids from the middle: skip exon 3.",
      export: "Drag the mRNA to the nuclear pore, or tap it.",
    };
    api.hint(h[stage]);
  };

  let exonNo = 0;
  return (
    <section className="play">
      <p className="instructions">
        {stage === "ends" && "Add the 5′ cap and the poly-A tail: drag each onto the correct end (or tap it, then an end)."}
        {stage === "cut" && "Tap each intron to splice it out."}
        {stage === "utr" && "Tap the part that will be translated into protein."}
        {stage === "alt" && <>Same gene, new protein. Tap exons to skip them, then splice to make <b>protein B</b>.</>}
        {stage === "export" && "Drag the mRNA to the nuclear pore (or tap Send)."}
      </p>

      {(stage === "ends" || stage === "cut") && (
        <div className="seg-scroll"><div className="pre-mrna">
          <button className={`end-slot ${ends.cap ? "done cap" : ""}`} data-drop="end-5" onClick={() => sel && placeEnd(sel, "5")} aria-label={ends.cap ? "5′ cap" : "5′ end"}>{ends.cap ? "cap G" : "5′"}</button>
          {segs.map((s, i) => {
            if (cut.includes(i)) return null;
            const label = s.kind === "exon" ? `Exon ${++exonNo}` : "Intron";
            return (
              <button key={i} className={`seg ${s.kind} ${stage === "cut" ? "cuttable" : ""}`} onClick={() => tapSeg(i)} aria-label={`${label}: ${s.seq}`} tabIndex={stage === "cut" ? 0 : -1}>
                <span className="seg-label">{label}</span><Seq seq={s.seq} />
              </button>
            );
          })}
          <button className={`end-slot ${ends.tail ? "done tail" : ""}`} data-drop="end-3" onClick={() => sel && placeEnd(sel, "3")} aria-label={ends.tail ? "Poly-A tail" : "3′ end"}>{ends.tail ? "AAAA…" : "3′"}</button>
        </div></div>
      )}
      {stage === "ends" && (
        <div className="base-pad">
          {(["cap", "tail"] as const).filter((w) => !ends[w]).map((w) => (
            <Draggable key={w} className="pad-btn label-chip" ghost={w === "cap" ? "5′ cap" : "poly-A"} ghostClass="label-ghost" selected={sel === w}
              label={<span className="part-label">{w === "cap" ? "5′ cap (modified G)" : "Poly-A tail (AAAA…)"}</span>} ariaLabel={w === "cap" ? "5 prime cap" : "Poly-A tail"}
              onTap={() => setSel(sel === w ? null : w)} onDrop={(t) => (t === "end-5" || t === "end-3") && placeEnd(w, t === "end-5" ? "5" : "3")} />
          ))}
        </div>
      )}

      {stage === "utr" && (
        <div className="seg-scroll"><div className="pre-mrna">
          <span className="end-slot done cap">cap G</span>
          <button className="seg utr" onClick={() => tapRegion("utr5")}><span className="seg-label">?</span><Seq seq={mature.slice(0, full.start)} /></button>
          <button className="seg exon" onClick={() => tapRegion("cds")}><span className="seg-label">?</span><Seq seq={mature.slice(full.start, codingEnd)} /></button>
          <button className="seg utr" onClick={() => tapRegion("utr3")}><span className="seg-label">?</span><Seq seq={mature.slice(codingEnd)} /></button>
          <span className="end-slot done tail">AAAA…</span>
        </div></div>
      )}

      {stage === "alt" && (
        <div className="card inset alt">
          <p>With all 4 exons → <b>protein A</b>: {proteinA.join("-")}</p>
          <p>Target <b>protein B</b>: {proteinB.join("-")}</p>
          <div className="exon-toggles">
            {[0, 1, 2, 3].map((e) => (
              <button key={e} className={`seg exon toggle ${skip.includes(e) ? "skipped" : ""}`} aria-pressed={!skip.includes(e)}
                onClick={() => { setMade(null); setSkip(skip.includes(e) ? skip.filter((x) => x !== e) : [...skip, e]); }}>
                <span className="seg-label">Exon {e + 1}{skip.includes(e) ? " (skip)" : ""}</span>
                <span className="exon-aas">{codonsOfExon(segs, e).map((c) => B.codonToAA(c)).filter((x) => x !== "stop").join("-") || "start"}</span>
              </button>
            ))}
          </div>
          <div className="row"><button className="btn primary" onClick={doSplice}>✂️ Splice</button>
            {made && <span>Result: <b>{made.join("-") || "no protein"}</b></span>}</div>
        </div>
      )}

      {stage === "export" && (
        <div className="export">
          <div className="nucleus-box">Nucleus
            <Draggable className="pad-btn mrna-chip" ghost="mRNA" ghostClass="label-ghost" label={<span>🧬 mature mRNA</span>} ariaLabel="Mature mRNA"
              onTap={() => {}} onDrop={(t) => t === "pore" && exportOut()} />
          </div>
          <div className="pore-box" data-drop="pore">Nuclear pore</div>
          <div className="cyto-box">Cytoplasm</div>
        </div>
      )}
      {stage === "export" && <div className="row"><button className="btn primary" onClick={exportOut}>Send through the pore →</button></div>}

      <div className="row"><button className="btn small" onClick={hint}>💡 Hint (−5)</button></div>
    </section>
  );
}

/** The codons contributed by one exon (exon 1 minus its 5′ UTR; exon 4 minus its 3′ UTR). */
function codonsOfExon(segs: B.Segment[], e: number): string[] {
  const exons = segs.filter((s) => s.kind === "exon").map((s) => s.seq);
  const all = B.translate(exons.join(""));
  let pos = 0;
  const startOf = exons.map((x) => { const p = pos; pos += x.length; return p; });
  return all.codons.filter((_, k) => {
    const at = all.start + k * 3;
    return at >= startOf[e] && at < startOf[e] + exons[e].length;
  });
}
