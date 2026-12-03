import { useCallback, useEffect, useMemo, useState } from "react";
import * as B from "../bio";
import { BasePad, BaseTile, Strand, useBaseKeys } from "../components/Base";
import type { LevelDef, PlayApi } from "../components/LevelShell";
import { useFollow } from "../components/useFollow";

export const transcriptionDef: LevelDef = {
  id: "transcription", num: 4, title: "Transcription", where: "Nucleus",
  intro: [
    "Transcription copies a gene's DNA into RNA. In eukaryotes it happens in the nucleus.",
    "RNA polymerase binds the promoter (with a TATA box), then moves along the template strand, reading it 3′→5′ and building mRNA 5′→3′. It needs no primer.",
    "Pairing rules: template A → U, T → A, G → C, C → G. At the terminator, it lets go.",
    "So the mRNA matches the other strand, the coding strand, just with U instead of T.",
  ],
  art: <TxArt />,
};

function TxArt() {
  return (
    <svg viewBox="0 0 170 120" className="art">
      <rect x="10" y="30" width="150" height="10" rx="4" className="dna-strand" />
      <rect x="10" y="62" width="150" height="10" rx="4" className="dna-strand" />
      <ellipse cx="88" cy="52" rx="30" ry="26" className="polymerase" />
      <text x="88" y="56" className="art-small">RNA pol</text>
      <path d="M58 70 q-20 25 -45 30" className="rna-line" />
      <text x="16" y="114" className="art-small left">mRNA 5′→3′</text>
      <path d="M125 52 l20 0 m-6 -5 l6 5 l-6 5" className="arrow" />
    </svg>
  );
}

type Round =
  | { kind: "double"; topLeft: B.End; promoter: [string, string]; gene: [string, string]; term: [string, string]; templateIsTop: boolean; mrna: string; coding: string }
  | { kind: "flip"; template: string; mrna: string; coding: string };

function makeRounds(r: () => number): Round[] {
  const doubles = [0, 1].map((k): Round => {
    const p = B.randomTranscription(r, { senseCodons: 2 + k, writtenFrom: "3" });
    const topLeft: B.End = k === 0 ? "5" : "3"; // round 2 flips which strand is on top
    // The template runs 3′→5′ left to right (RNA polymerase moves right). Its partner is the coding strand.
    const codingPromoter = "TATAAA" + B.randomDNA(r, 2);
    const codingTerm = B.randomDNA(r, 4);
    const tPromoter = B.complementDNA(codingPromoter), tTerm = B.complementDNA(codingTerm);
    const templateIsTop = topLeft === "3";
    const pair = (coding: string, template: string): [string, string] => (templateIsTop ? [template, coding] : [coding, template]);
    return { kind: "double", topLeft, templateIsTop, mrna: p.mrna, coding: p.coding,
      promoter: pair(codingPromoter, tPromoter), gene: pair(p.coding, p.template), term: pair(codingTerm, tTerm) };
  });
  const flips = [0, 1].map((k): Round => {
    const p = B.randomTranscription(r, { senseCodons: 2 + k, writtenFrom: "5" });
    return { kind: "flip", template: p.template, mrna: p.mrna, coding: p.coding };
  });
  return [...doubles, ...flips];
}

const WINDOW = 4000; // ms to keep a combo going

export default function Transcription({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [rounds] = useState(() => makeRounds(r));
  const [k, setK] = useState(0);
  const round = rounds[k];
  const [stage, setStage] = useState<"template" | "promoter" | "build" | "compare">(round.kind === "double" ? "template" : "build");
  const [built, setBuilt] = useState("");
  const [combo, setCombo] = useState(0);
  const [lastAt, setLastAt] = useState(0);
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 200); return () => clearInterval(t); }, []);
  useFollow(".rna-cell.active", `${k}-${built.length}-${stage}`);
  const timeLeft = lastAt ? Math.max(0, WINDOW - (Date.now() - lastAt)) : WINDOW;

  const nextRound = () => {
    if (k + 1 >= rounds.length) { api.finish(); return; }
    const nk = k + 1;
    setK(nk); setBuilt(""); setCombo(0); setLastAt(0);
    setStage(rounds[nk].kind === "double" ? "template" : "build");
    if (rounds[nk].kind === "flip") api.info("New twist: the template is written 5′→3′. The mRNA must still be written 5′→3′, so start from the template's 3′ end (its right side).");
  };

  // which template base pairs with mRNA position i
  const templateBaseFor = (i: number) => (round.kind === "double" ? (round.templateIsTop ? round.gene[0] : round.gene[1])[i] : round.template[round.template.length - 1 - i]);

  const add = useCallback((b: string) => {
    if (stage !== "build") return;
    const i = built.length;
    const want = round.mrna[i];
    if (b !== want) {
      const tb = templateBaseFor(i);
      setCombo(0);
      const flipNote = round.kind === "flip" ? ` Count from the template's 3′ end: mRNA base ${i + 1} pairs with the ${i + 1}${["st", "nd", "rd"][i] ?? "th"} base from the right.` : "";
      api.bad(b === "T" ? "RNA has no T. Opposite a template A, RNA polymerase adds U." :
        `Template ${tb} pairs with ${B.rnaFor(tb)} in RNA (A→U, T→A, G→C, C→G).${flipNote}`, "transcription");
      return;
    }
    const now = Date.now();
    const c = lastAt && now - lastAt <= WINDOW ? Math.min(combo + 1, 5) : 1;
    setCombo(c); setLastAt(now);
    const nb = built + b;
    setBuilt(nb);
    api.good(c > 1 ? `Combo ×${c}!` : undefined, 5 * c);
    if (nb.length === round.mrna.length) {
      api.info(round.kind === "double" ? "Terminator reached: RNA polymerase lets go and the mRNA is released." : "Done! You flipped the template correctly.");
      setStage("compare");
    }
  }, [api, built, combo, lastAt, round, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useBaseKeys(["A", "U", "G", "C", "T"], add, stage === "build");

  const pickStrand = (top: boolean) => {
    if (round.kind !== "double") return;
    if (top === round.templateIsTop) {
      api.good("Right: the template runs 3′→5′ in the direction RNA polymerase moves.");
      setStage("promoter");
      api.info("Now tap the promoter: where RNA polymerase binds before the gene.");
    } else api.bad("That strand runs 5′→3′ to the right. RNA polymerase reads the template 3′→5′ (building RNA 5′→3′), so the template is the strand whose left end is 3′.", "transcription");
  };
  const pickRegion = (region: "promoter" | "gene" | "term") => {
    if (region === "promoter") { api.good("Promoter found! The TATA box and transcription factors guide RNA polymerase here."); setStage("build"); api.info("Build the mRNA under the gene, base by base. Keep a quick rhythm for combo points!"); }
    else if (region === "gene") api.bad("That's the gene itself. RNA polymerase first binds the promoter, which sits just before (upstream of) the gene.", "transcription");
    else api.bad("That's the terminator, where transcription ends. The promoter is at the start, before the gene.", "transcription");
  };

  const hint = () => {
    if (stage === "template") api.hint("Look at the end labels. The template is the strand that reads 3′→5′ from left to right.");
    else if (stage === "promoter") api.hint("Look for the TATA box, upstream (left) of the gene.");
    else if (stage === "build") { const tb = templateBaseFor(built.length); api.hint(`Next template base is ${tb}, so add ${B.rnaFor(tb)}.`); }
  };

  return (
    <section className="play">
      <p className="instructions">
        <span className="muted">Round {k + 1} of {rounds.length}. </span>
        {stage === "template" && "Tap the TEMPLATE strand. RNA polymerase will move left → right."}
        {stage === "promoter" && "Tap the promoter on the template strand."}
        {stage === "build" && (round.kind === "double" ? <>Build the mRNA: tap or drag bases, or press <kbd>A</kbd> <kbd>U</kbd> <kbd>G</kbd> <kbd>C</kbd>.</> :
          <>The template is written <b>5′→3′</b>. Write the mRNA <b>5′→3′</b>.</>)}
        {stage === "compare" && "Compare the coding strand and your mRNA."}
      </p>

      {round.kind === "double" ? (
        <div className="tx-scroll">
          <div className="tx">
            {[0, 1].map((row) => {
              const isTemplate = (row === 0) === round.templateIsTop;
              const left = row === 0 ? round.topLeft : B.partnerLeftEnd(round.topLeft);
              return (
                <div key={row} className={`tx-strand ${stage !== "template" && isTemplate ? "is-template" : ""} ${stage === "template" ? "pickable" : ""}`}
                  role={stage === "template" ? "button" : undefined} tabIndex={stage === "template" ? 0 : undefined}
                  onClick={() => stage === "template" && pickStrand(row === 0)}
                  onKeyDown={(e) => { if (stage === "template" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickStrand(row === 0); } }}
                  aria-label={`${row === 0 ? "Top" : "Bottom"} strand, written ${left}′ to ${B.partnerLeftEnd(left)}′`}>
                  <span className="end-label fixed">{left}′</span>
                  <Region seq={round.promoter[row]} kind="promoter" clickable={stage === "promoter" && isTemplate} onPick={() => pickRegion("promoter")} />
                  <Region seq={round.gene[row]} kind="gene" clickable={stage === "promoter" && isTemplate} onPick={() => pickRegion("gene")} />
                  <Region seq={round.term[row]} kind="term" clickable={stage === "promoter" && isTemplate} onPick={() => pickRegion("term")} />
                  <span className="end-label fixed">{B.partnerLeftEnd(left)}′</span>
                </div>
              );
            })}
            {(stage === "build" || stage === "compare") && (
              <div className="tx-rna" aria-label="mRNA being built">
                <span className="end-label fixed">5′</span>
                <span className="pad-region">{round.promoter[0].replace(/./g, " ").split("").map((_, i) => <span key={i} className="base base-md ghost-cell" />)}</span>
                <span className="gene-region">{[...round.mrna].map((_, i) => (
                  <span key={i} className={`rna-cell ${i === built.length && stage === "build" ? "active" : ""}`} data-drop={i === built.length ? "next" : undefined}>
                    {built[i] ? <BaseTile base={built[i]} /> : <span className="slot-dot" />}
                    {i === built.length && stage === "build" && <span className="polymerase-chip">RNA pol →</span>}
                  </span>))}</span>
                <span className="end-label fixed">3′</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flip">
          <div className="flip-row"><span className="row-label">Template</span><span className="end-label fixed">5′</span><Strand seq={round.template} /><span className="end-label fixed">3′</span></div>
          <div className="flip-row"><span className="row-label">mRNA</span><span className="end-label fixed">5′</span>
            <span className="strand">{[...round.mrna].map((_, i) => (
              <span key={i} className={`rna-cell ${i === built.length && stage === "build" ? "active" : ""}`} data-drop={i === built.length ? "next" : undefined}>
                {built[i] ? <BaseTile base={built[i]} /> : <span className="slot-dot" />}</span>))}</span>
            <span className="end-label fixed">3′</span></div>
        </div>
      )}

      {stage === "build" && (
        <>
          <div className="combo" aria-live="off">
            <div className="combo-bar"><i style={{ width: `${(timeLeft / WINDOW) * 100}%` }} /></div>
            <span>{combo > 1 ? `Combo ×${combo}` : "Keep a rhythm for combos"}</span>
          </div>
          <BasePad bases={["A", "U", "G", "C"]} mode="place" onPick={add} onDrop={(b, t) => t === "next" && add(b)} />
        </>
      )}

      {stage === "compare" && (
        <div className="compare card inset">
          <div className="flip-row"><span className="row-label">Coding DNA</span><span className="end-label fixed">5′</span><Strand seq={round.coding} /><span className="end-label fixed">3′</span></div>
          <div className="flip-row"><span className="row-label">mRNA</span><span className="end-label fixed">5′</span><Strand seq={round.mrna} /><span className="end-label fixed">3′</span></div>
          <p>Same sequence! The mRNA matches the <b>coding</b> strand, with <BaseTile base="U" size="sm" /> wherever the DNA has <BaseTile base="T" size="sm" />.
            It's complementary to the <b>template</b>.</p>
          <button className="btn primary" onClick={nextRound} autoFocus>{k + 1 < rounds.length ? "Next round →" : "Finish"}</button>
        </div>
      )}
      {stage !== "compare" && <div className="row"><button className="btn small" onClick={hint}>💡 Hint (−5)</button></div>}
    </section>
  );
}

function Region({ seq, kind, clickable, onPick }: { seq: string; kind: "promoter" | "gene" | "term"; clickable: boolean; onPick: () => void }) {
  const label = kind === "promoter" ? "Promoter" : kind === "gene" ? "Gene" : "Terminator";
  return (
    <span className={`region r-${kind} ${clickable ? "clickable" : ""}`} role={clickable ? "button" : undefined} tabIndex={clickable ? 0 : undefined}
      aria-label={clickable ? label : undefined}
      onClick={(e) => { if (clickable) { e.stopPropagation(); onPick(); } }}
      onKeyDown={(e) => { if (clickable && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onPick(); } }}>
      <span className="region-tag">{label}</span>
      {[...seq].map((b, i) => <BaseTile key={i} base={b} />)}
    </span>
  );
}
