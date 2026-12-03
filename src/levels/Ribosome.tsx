import { useMemo, useState } from "react";
import * as B from "../bio";
import { BaseTile } from "../components/Base";
import { CodonTableButton } from "../components/CodonTable";
import type { LevelDef, PlayApi } from "../components/LevelShell";
import { useFollow } from "../components/useFollow";

export const ribosomeDef: LevelDef = {
  id: "ribosome", num: 6, title: "Ribosome", where: "Cytoplasm",
  intro: [
    "Translation turns the mRNA's code into a protein. It happens on ribosomes in the cytoplasm.",
    "The small subunit binds the 5′ cap and scans 5′→3′ to the first AUG (Met). The initiator tRNA (anticodon UAC) sits in the P site.",
    "Then a loop: the matching tRNA enters the A site, a peptide bond joins the amino acids, and the ribosome moves one codon toward 3′. Empty tRNAs leave from the E site.",
    "At a stop codon (UAA, UAG, UGA) no tRNA fits; a release factor binds and the protein is let go. Protein grows N-terminus → C-terminus.",
  ],
  art: <RiboArt />,
};

function RiboArt() {
  return (
    <svg viewBox="0 0 180 120" className="art">
      <ellipse cx="90" cy="45" rx="60" ry="30" className="ribo-large" />
      <ellipse cx="90" cy="88" rx="60" ry="16" className="ribo-small" />
      {["E", "P", "A"].map((s, i) => <text key={s} x={55 + i * 35} y="52" className="art-letter dark">{s}</text>)}
      <line x1="5" y1="76" x2="175" y2="76" className="rna-line" />
      <text x="8" y="70" className="art-small left">5′</text><text x="166" y="70" className="art-small left">3′</text>
      {[0, 1, 2].map((i) => <circle key={i} cx={60 - i * 18} cy={12 - i * 2} r="7" className="aa-bead" />)}
    </svg>
  );
}

type Choice = { kind: "trna"; anticodon: string } | { kind: "rf" };
type Step = "scan" | "pick" | "bond" | "move" | "released";

function choicesFor(r: () => number, codon: string): Choice[] {
  if (B.isStop(codon)) {
    // stop codon: tRNA decoys only, plus the release factor
    const decoys = new Set<string>([B.anticodon(codon)]);
    while (decoys.size < 3) decoys.add(B.anticodon(B.pick(r, Object.keys(B.CODON_TABLE).filter((c) => !B.isStop(c)))));
    return shuffle(r, [...[...decoys].map((a): Choice => ({ kind: "trna", anticodon: a })), { kind: "rf" }]);
  }
  const right = B.anticodon(codon);
  const set = new Set<string>([right]);
  if (codon !== right) set.add(codon); // classic mistake: copying the codon instead of pairing
  while (set.size < 3) set.add(B.anticodon(B.pick(r, Object.keys(B.CODON_TABLE))));
  return shuffle(r, [...[...set].map((a): Choice => ({ kind: "trna", anticodon: a })), { kind: "rf" }]);
}

function shuffle<T>(r: () => number, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const GENES = 2;

export default function Ribosome({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [genes] = useState(() => Array.from({ length: GENES }, (_, k) => B.randomMRNA(r, { utr5: 6 + k * 2, senseCodons: 3 + k, utr3: 4 })));
  const [g, setG] = useState(0);
  const gene = genes[g];
  const tl = useMemo(() => B.translate(gene.mrna), [gene]);
  const [step, setStep] = useState<Step>("scan");
  // index of the codon in the A site (P site = a - 1)
  const [a, setA] = useState(1);
  const [protein, setProtein] = useState<string[]>([]);
  const [aFilled, setAFilled] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [exited, setExited] = useState(0);

  const aCodon = tl.codons[a];
  useFollow(".codon.site-A", `${g}-${a}-${step === "scan"}`);

  const startElongation = () => {
    setProtein(["Met"]); setA(1); setAFilled(false); setStep("pick");
    setChoices(choicesFor(r, tl.codons[1]));
  };

  const tapBase = (i: number) => {
    if (step !== "scan") return;
    const c = gene.mrna.slice(i, i + 3);
    if (i === tl.start) {
      api.good("Start codon AUG found! The initiator tRNA (anticodon UAC) brings Met into the P site, and the large subunit joins.", 15);
      startElongation();
    } else if (c === "AUG") api.bad("That's an AUG, but not the first one. The small subunit scans from the 5′ cap and starts at the FIRST AUG it meets.", "translation");
    else if (i < tl.start && gene.mrna.indexOf("AUG") === tl.start) api.bad(`${c.length === 3 ? c : "That"} isn't AUG. Keep scanning 5′→3′ until you reach the first A-U-G.`, "translation");
    else api.bad(`${c.length === 3 ? c : "That"} isn't the start. Translation begins at the first AUG from the 5′ end.`, "translation");
  };

  const choose = (ch: Choice) => {
    if (step === "bond" || step === "move") {
      api.bad(step === "bond" ? "The A site is already full. Next, form the peptide bond." : "First translocate: the ribosome must move so the A site is empty again.", "translation");
      return;
    }
    if (step !== "pick") return;
    const stop = B.isStop(aCodon);
    if (ch.kind === "rf") {
      if (!stop) { api.bad(`${aCodon} codes for ${B.codonToAA(aCodon)}, so a tRNA fits. Release factors only bind stop codons (UAA, UAG, UGA).`, "translation"); return; }
      api.good("Release factor binds the stop codon. The finished protein is released and the ribosome comes apart.", 20);
      setStep("released");
      return;
    }
    if (stop) { api.bad(`${aCodon} is a stop codon. No tRNA has a matching anticodon, so a release factor binds instead.`, "translation"); return; }
    const right = B.anticodon(aCodon);
    if (ch.anticodon !== right) {
      api.bad(ch.anticodon === aCodon
        ? `That anticodon just copies the codon. Anticodons are complementary: ${aCodon} pairs with ${right} (A–U, G–C).`
        : `${ch.anticodon} doesn't pair with ${aCodon}. The match is ${right} (A–U, G–C), carrying ${B.codonToAA(aCodon)}.`, "translation");
      return;
    }
    api.good(`tRNA ${right} carrying ${B.codonToAA(aCodon)} enters the A site.`);
    setAFilled(true); setStep("bond");
  };

  const bond = () => {
    if (step === "pick") { api.bad("The A site is empty. A tRNA has to bring the next amino acid first.", "translation"); return; }
    if (step === "move") { api.bad("The peptide bond is already made. Now the ribosome moves (translocation).", "translation"); return; }
    if (step !== "bond") return;
    const next = [...protein, B.codonToAA(aCodon)];
    setProtein(next);
    api.good(`Peptide bond! The chain moves onto the tRNA in the A site: ${next.join("-")}.`);
    setStep("move");
  };

  const move = () => {
    if (step === "pick") { api.bad("Nothing to move yet: bring a tRNA into the A site, then form the peptide bond.", "translation"); return; }
    if (step === "bond") { api.bad("Form the peptide bond before moving, or the new amino acid would be left behind.", "translation"); return; }
    if (step !== "move") return;
    const na = a + 1;
    setA(na); setAFilled(false); setExited((n) => n + 1); setStep("pick");
    setChoices(choicesFor(r, tl.codons[na]));
    api.good("Translocation: the ribosome moves one codon toward 3′. The empty tRNA leaves from the E site.", 5);
  };

  const nextGene = () => {
    if (g + 1 >= GENES) { api.finish(); return; }
    setG(g + 1); setStep("scan"); setProtein([]); setA(1); setExited(0);
    api.info("New mRNA! Find its start codon.");
  };

  const hint = () => {
    if (step === "scan") api.hint("Read from the 5′ end and look for the first A, U, G in a row.");
    else if (step === "pick") api.hint(B.isStop(aCodon) ? `${aCodon} is a stop codon: call the release factor.` : `Pair each base: ${aCodon} → anticodon ${B.anticodon(aCodon)}.`);
    else if (step === "bond") api.hint("tRNA is in place: form the peptide bond.");
    else if (step === "move") api.hint("Bond formed: translocate (move the ribosome one codon).");
  };

  // layout: show mRNA as triplets from the start codon, UTRs as loose bases
  const pIndex = a - 1;
  return (
    <section className="play">
      <p className="instructions">
        <span className="muted">mRNA {g + 1} of {GENES}. </span>
        {step === "scan" && "The small subunit is on the 5′ cap. Tap the start codon (tap its first base)."}
        {step === "pick" && (B.isStop(aCodon) ? "A stop codon is in the A site. What binds?" : "Pick the tRNA whose anticodon pairs with the codon in the A site.")}
        {step === "bond" && "Both sites are full. Next step?"}
        {step === "move" && "Peptide bond made. Next step?"}
        {step === "released" && "Protein released!"}
      </p>

      <div className="ribo-scroll">
        <div className={`mrna-line ${step === "scan" ? "scan" : ""}`} aria-label={`mRNA 5′ ${gene.mrna} 3′`}>
          <span className="cap" title="5′ cap">5′ cap</span>
          {step === "scan"
            ? [...gene.mrna].map((b, i) => (
              <button key={i} className="base-btn" onClick={() => tapBase(i)} aria-label={`Base ${i + 1}: ${b}`}><BaseTile base={b} /></button>))
            : <>
              {[...gene.utr5].map((b, i) => <BaseTile key={"u" + i} base={b} dim />)}
              {tl.codons.map((c, i) => {
                const site = step === "released" ? "" : i === a ? "A" : i === pIndex ? "P" : i === pIndex - 1 ? "E" : "";
                return (
                  <span key={i} className={`codon ${site ? "site site-" + site : ""} ${i < pIndex - 1 ? "done" : ""}`}>
                    {site && <span className="site-tag">{site}</span>}
                    {[...c].map((b, k) => <BaseTile key={k} base={b} />)}
                    {(site === "P" || (site === "A" && aFilled)) && <span className="trna">{B.anticodon(c)}<small>3′→5′</small></span>}
                    {site === "E" && exited > 0 && <span className="trna leaving">exit</span>}
                  </span>
                );
              })}
              {[...gene.mrna.slice(tl.start + tl.codons.length * 3)].map((b, i) => <BaseTile key={"t" + i} base={b} dim />)}
            </>}
          <span className="end-label fixed">3′</span>
        </div>
      </div>

      {step !== "scan" && (
        <div className="protein" aria-label={`Protein so far: ${protein.join("-")}`}>
          <span className="term">N</span>
          {protein.map((aa, i) => <span key={i} className="aa">{aa}</span>)}
          <span className="term">{step === "released" ? "C" : "…"}</span>
        </div>
      )}

      {(step === "pick" || step === "bond" || step === "move") && (
        <>
          <div className="trna-choices" role="group" aria-label="What enters the A site">
            {choices.map((ch, i) => (
              <button key={i} className={`trna-btn ${ch.kind === "rf" ? "rf" : ""}`} onClick={() => choose(ch)}>
                {ch.kind === "rf" ? <>Release factor<small>for stop codons</small></> :
                  <>tRNA <b>{ch.anticodon}</b><small>anticodon 3′→5′</small></>}
              </button>
            ))}
          </div>
          <div className="row">
            <button className="btn" onClick={bond}>🔗 Form peptide bond</button>
            <button className="btn" onClick={move}>➡️ Translocate</button>
          </div>
        </>
      )}

      {step === "released" && (
        <div className="card inset">
          <p>Protein: <b>{tl.aminoAcids.filter((x) => x !== "stop").join("-")}</b> (N-terminus → C-terminus), coded by mRNA read 5′→3′.</p>
          <p className="muted">Many ribosomes can read one mRNA at once (a polyribosome). Later the mRNA is broken down, so the cell controls how much protein is made.</p>
          <button className="btn primary" onClick={nextGene} autoFocus>{g + 1 < GENES ? "Next mRNA →" : "Finish"}</button>
        </div>
      )}

      {step !== "released" && (
        <div className="row">
          <button className="btn small" onClick={hint}>💡 Hint (−5)</button>
          <CodonTableButton highlight={step === "scan" ? "AUG" : aCodon} />
        </div>
      )}
    </section>
  );
}
