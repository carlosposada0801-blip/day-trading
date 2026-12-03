import { useMemo, useState } from "react";
import * as B from "../bio";
import { BaseTile, useBaseKeys } from "../components/Base";
import { CodonTableButton } from "../components/CodonTable";
import type { LevelDef, PlayApi } from "../components/LevelShell";

export const mutationDef: LevelDef = {
  id: "mutation", num: 7, title: "Mutation lab", where: "Cytoplasm",
  intro: [
    "A mutation is a change in the DNA sequence. It shows up in the mRNA and can change the protein.",
    "Silent: the codon changes but still codes for the same amino acid. Missense: one amino acid is swapped for another.",
    "Nonsense: a codon becomes a stop codon, so the protein is cut short.",
    "Frameshift: inserting or deleting bases (not a multiple of 3) shifts how every later codon is read. Adding or removing exactly 3 bases adds or removes one amino acid without a frameshift.",
  ],
  art: <MutArt />,
};

function MutArt() {
  return (
    <svg viewBox="0 0 200 90" className="art">
      {["THE", "CAT", "ATE", "THE", "RAT"].map((w, i) => <text key={i} x={22 + i * 39} y="30" className="art-word">{w}</text>)}
      <path d="M100 40 v12 m-6 -6 l6 6 l6 -6" className="arrow" />
      {["THE", "ATA", "TET", "HER", "AT"].map((w, i) => <text key={i} x={22 + i * 39} y="78" className="art-word bad">{w}</text>)}
    </svg>
  );
}

type Goal = "silent" | "missense" | "nonsense" | "frameshift";
const GOALS: Goal[] = ["silent", "missense", "nonsense", "frameshift"];
const EXPLAIN: Record<B.MutationType, string> = {
  silent: "the protein didn't change (same amino acid)",
  missense: "one amino acid changed to a different one",
  nonsense: "a codon became a stop codon, cutting the protein short",
  frameshift: "the reading frame shifted, scrambling every codon after it",
  "in-frame insertion": "3 bases were added, so one amino acid was added without a frameshift",
  "in-frame deletion": "3 bases were removed, so one amino acid was lost without a frameshift",
};
const HOW: Record<Goal, string> = {
  silent: "Change the 3rd base of a codon; many amino acids have several codons that differ only there.",
  missense: "Change the 1st or 2nd base of a codon.",
  nonsense: "Turn a codon into UAA, UAG or UGA (look for a codon one base away).",
  frameshift: "Insert or delete a single base.",
};

const HBB = "AUGGUGCAUCUGACUCCUGAGGAGAAG"; // start of the β-globin gene (mRNA)
const SICKLE = B.substitute(HBB, 19, "U"); // codon 7: GAG → GUG (Glu6Val)

export default function Mutation({ api }: { api: PlayApi }) {
  const [stage, setStage] = useState<"cat" | "make" | "sickle" | "name">("cat");
  return (
    <section className="play">
      {stage === "cat" && <Cat api={api} onDone={() => { setStage("make"); api.info("Now real mutations. Make each type in this gene."); }} />}
      {stage === "make" && <Make api={api} onDone={() => { setStage("sickle"); api.info("A real disease: sickle-cell anemia."); }} />}
      {stage === "sickle" && <Sickle api={api} onDone={() => { setStage("name"); api.info("Last: name that mutation."); }} />}
      {stage === "name" && <NameIt api={api} />}
    </section>
  );
}

// ---------- THE CAT ATE THE RAT ----------

function Cat({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const text = "THECATATETHERAT";
  const [step, setStep] = useState<"one" | "three" | "done">("one");
  const [result, setResult] = useState<string[] | null>(null);
  const words = B.regroupTriplets(text);
  const delLetter = (i: number) => {
    if (step !== "one") return;
    const out = B.regroupTriplets(B.deleteAt(text, i, 1));
    setResult(out);
    api.good("Deleting 1 letter shifts the reading frame: every word after it is nonsense. That's a frameshift.");
    setTimeout(() => { setStep("three"); setResult(null); api.info("Now delete a whole word (3 letters): tap a word."); }, 2200);
  };
  const delWord = (w: number) => {
    if (step !== "three") return;
    const out = B.regroupTriplets(B.deleteAt(text, w * 3, 3));
    setResult(out);
    api.good("Deleting 3 letters removes one word, but the rest still reads fine. In a gene, that's one amino acid lost, no frameshift.", 15);
    setStep("done");
  };
  return (
    <>
      <p className="instructions">Codons are read 3 letters at a time, like this sentence. {step === "one" ? "Tap any letter to delete it." : step === "three" ? "Tap a word to delete all 3 of its letters." : ""}</p>
      <div className="cat">
        {words.map((w, wi) => (
          <button key={wi} className={`cat-word ${step === "three" ? "pickable" : ""}`} onClick={() => delWord(wi)} tabIndex={step === "three" ? 0 : -1} aria-label={`Word ${w}`}>
            {[...w].map((ch, k) => (
              <span key={k} className={`cat-letter ${step === "one" ? "pickable" : ""}`} role={step === "one" ? "button" : undefined} tabIndex={step === "one" ? 0 : undefined}
                onClick={(e) => { if (step === "one") { e.stopPropagation(); delLetter(wi * 3 + k); } }}
                onKeyDown={(e) => { if (step === "one" && e.key === "Enter") { e.stopPropagation(); delLetter(wi * 3 + k); } }}>{ch}</span>
            ))}
          </button>
        ))}
      </div>
      {result && <div className="cat result">{result.map((w, i) => <span key={i} className={`cat-word ${words.includes(w) && w.length === 3 ? "" : "garbled"}`}>{w}</span>)}</div>}
      {step === "done" && <div className="row"><button className="btn primary" onClick={onDone} autoFocus>Try it on a gene →</button></div>}
    </>
  );
}

// ---------- the sequence editor ----------

function Editor({ seq, locked, lockWhy, onApply, highlight }: {
  seq: string; locked: (i: number) => boolean; lockWhy: (i: number) => string; onApply: (mutated: string, why?: string) => void; highlight?: number;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const [mode, setMode] = useState<"sub" | "ins">("sub");
  const cs = B.codons(seq);
  const choose = (i: number) => { if (locked(i)) { onApply("", lockWhy(i)); return; } setSel(i); };
  const apply = (b: string) => {
    if (sel === null) return;
    if (mode === "sub") { if (b === seq[sel]) return; onApply(B.substitute(seq, sel, b)); }
    else onApply(B.insertAt(seq, sel, b));
    setSel(null); setMode("sub");
  };
  useBaseKeys(["A", "U", "G", "C"], apply, sel !== null);
  return (
    <div className="editor">
      <div className="codon-row">
        {cs.map((c, ci) => (
          <span key={ci} className={`codon-box ${highlight === ci ? "hl" : ""}`}>
            <span className="codon-bases">{[...c].map((b, k) => {
              const i = ci * 3 + k;
              return <button key={k} className={`ed-base ${sel === i ? "sel" : ""}`} onClick={() => choose(i)} aria-label={`Codon ${ci + 1} base ${k + 1}: ${b}`}><BaseTile base={b} /></button>;
            })}</span>
            <span className={`aa-tag ${B.codonToAA(c) === "stop" ? "stop" : ""}`}>{B.codonToAA(c)}</span>
          </span>
        ))}
      </div>
      {sel !== null && (
        <div className="ed-pad">
          <span className="muted">{mode === "sub" ? `Change base ${sel + 1} (${seq[sel]}) to:` : `Insert before base ${sel + 1}:`}</span>
          {["A", "U", "G", "C"].map((b) => <button key={b} className="ed-choice" onClick={() => apply(b)} disabled={mode === "sub" && b === seq[sel]}><BaseTile base={b} /><kbd>{b}</kbd></button>)}
          {mode === "sub" && <>
            <button className="btn small" onClick={() => setMode("ins")}>＋ Insert</button>
            <button className="btn small" onClick={() => { onApply(B.deleteAt(seq, sel, 1)); setSel(null); }}>－ Delete</button>
          </>}
          <button className="btn small ghost" onClick={() => { setSel(null); setMode("sub"); }}>Cancel</button>
        </div>
      )}
    </div>
  );
}

const lastCodon = (seq: string) => B.codons(seq).length - 1;

function Make({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const r = useMemo(() => B.rng(), []);
  const [orf] = useState(() => {
    for (;;) {
      const o = B.randomORF(r, 5);
      if (GOALS.every((g) => B.makeMutation(r, o, g))) return o;
    }
  });
  const [k, setK] = useState(0);
  const [last, setLast] = useState<B.MutationResult & { mutated: string } | null>(null);
  const goal = GOALS[k];
  const onApply = (mutated: string, why?: string) => {
    if (why) { api.bad(why, "mutations"); return; }
    const res = B.classifyMutation(orf, mutated);
    setLast({ ...res, mutated });
    if (res.type === goal) {
      api.good(`${cap(goal)}! ${cap(EXPLAIN[goal])}.`, 15);
    } else api.bad(`That's a ${res.type} mutation: ${EXPLAIN[res.type]}. You need a ${goal} mutation. ${HOW[goal]}`, "mutations");
  };
  const done = last && last.type === goal;
  const next = () => { setLast(null); if (k + 1 < GOALS.length) setK(k + 1); else onDone(); };
  return (
    <>
      <p className="instructions">Goal {k + 1} of 4: make a <b>{goal.toUpperCase()}</b> mutation. Tap a base, then change, insert or delete.</p>
      {!done && <Editor key={k} seq={orf} locked={(i) => i < 3 || Math.floor(i / 3) === lastCodon(orf)}
        lockWhy={(i) => (i < 3 ? "Leave the start codon AUG alone: without it, no protein is made at all." : "Leave the stop codon alone for this puzzle.")} onApply={onApply} />}
      {last && <Compare before={last.before} after={last.after} beforeSeq={orf} afterSeq={last.mutated} />}
      <div className="row">
        {done && <button className="btn primary" onClick={next} autoFocus>{k + 1 < GOALS.length ? "Next goal →" : "Continue →"}</button>}
        {!done && <button className="btn small" onClick={() => api.hint(HOW[goal])}>💡 Hint (−5)</button>}
        <CodonTableButton />
      </div>
    </>
  );
}

function Compare({ before, after, beforeSeq, afterSeq }: { before: string[]; after: string[]; beforeSeq: string; afterSeq: string }) {
  const sp = (s: string) => (s.match(/.{1,3}/g) ?? []).join(" ");
  return (
    <div className="card inset compare-mut">
      <div><span className="row-label">Before</span><code>{sp(beforeSeq)}</code><div className="protein">{before.map((a, i) => <span key={i} className="aa">{a}</span>)}</div></div>
      <div><span className="row-label">After</span><code>{sp(afterSeq)}</code><div className="protein">{after.map((a, i) => <span key={i} className={`aa ${a !== before[i] ? "changed" : ""}`}>{a}</span>)}</div></div>
    </div>
  );
}

function Sickle({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const [res, setRes] = useState<(B.MutationResult & { mutated: string }) | null>(null);
  const onApply = (mutated: string, why?: string) => {
    if (why) { api.bad(why, "mutations"); return; }
    if (mutated === SICKLE) {
      const r = B.classifyMutation(HBB, mutated);
      setRes({ ...r, mutated });
      api.good("GAG → GUG: Glu becomes Val. One base, one amino acid: a missense mutation. The hemoglobin sticks together and red blood cells bend into a sickle shape.", 20);
    } else {
      const r = B.classifyMutation(HBB, mutated);
      api.bad(`That's a ${r.type} mutation somewhere else. Sickle-cell changes the middle A of codon 7 (the first GAG, Glu) to U.`, "mutations");
    }
  };
  return (
    <>
      <p className="instructions">This is the start of the β-globin (hemoglobin) mRNA. Sickle-cell anemia comes from <b>GAG → GUG</b> in codon 7 (highlighted). Make that mutation.</p>
      {!res && <Editor seq={HBB} highlight={6} locked={(i) => i < 3} lockWhy={() => "Leave the start codon alone."} onApply={onApply} />}
      {res && <Compare before={res.before} after={res.after} beforeSeq={HBB} afterSeq={res.mutated} />}
      <div className="row">{res ? <button className="btn primary" onClick={onDone} autoFocus>Next →</button> :
        <button className="btn small" onClick={() => api.hint("Tap the middle base (A) of the highlighted GAG and change it to U.")}>💡 Hint (−5)</button>}</div>
    </>
  );
}

function NameIt({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [rounds] = useState(() => Array.from({ length: 3 }, (_, i) => {
    for (;;) {
      const t = i === 0 ? B.pick(r, ["silent", "nonsense"] as Goal[]) : B.pick(r, GOALS);
      const m = B.makeMutation(r, B.randomORF(r, 4), t);
      if (m) return { ...m, t };
    }
  }));
  const [k, setK] = useState(0);
  const [answered, setAnswered] = useState(false);
  const m = rounds[k];
  const pick = (g: Goal) => {
    if (answered) return;
    if (g === m.t) { setAnswered(true); api.good(`Yes, ${g}: ${EXPLAIN[g]}.`, 15); }
    else api.bad(`Not ${g}. Compare the proteins: did the length change after the mutation? Did one amino acid change, or none? Did a stop appear early? ${g === "frameshift" ? "A frameshift needs a base added or removed." : ""}`.trim(), "mutations");
  };
  const next = () => { if (k + 1 < rounds.length) { setK(k + 1); setAnswered(false); } else api.finish(); };
  return (
    <>
      <p className="instructions">Name that mutation ({k + 1} of {rounds.length}).</p>
      <Compare before={m.before} after={m.after} beforeSeq={m.original} afterSeq={m.mutated} />
      <div className="trna-choices">{GOALS.map((g) => <button key={g} className="trna-btn" onClick={() => pick(g)} disabled={answered}>{cap(g)}</button>)}</div>
      <div className="row">{answered && <button className="btn primary" onClick={next} autoFocus>{k + 1 < rounds.length ? "Next →" : "Finish"}</button>}<CodonTableButton /></div>
    </>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
