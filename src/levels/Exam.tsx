import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as B from "../bio";
import { BaseTile } from "../components/Base";
import { CodonTableButton } from "../components/CodonTable";
import { MCView } from "../components/LevelShell";
import { BANK, TOPICS, type MCQ, type ShortQ, type Topic } from "../content/questions";
import { play } from "../sound";
import { recordExam, recordTopic, type LevelId } from "../store";

// ---------- generated problems (every answer comes from bio.ts) ----------

export interface GenQ {
  kind: "gen"; topic: Topic; prompt: ReactNode; answerText: string;
  check: (input: string) => boolean; explain: string; inputHint: string;
}
export type ExamQ = { kind: "mc"; q: MCQ } | { kind: "short"; q: ShortQ } | GenQ;

export const letters = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");
const proteinWords = (s: string) => {
  const w = s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (w[w.length - 1] === "stop") w.pop();
  return w.join("-");
};
export const sameProtein = (input: string, aas: string[]) => proteinWords(input) === proteinWords(aas.join("-"));

const seqLine = (s: string, left: string, right: string) =>
  <span className="seq-line" aria-label={`${left}′ ${s} ${right}′`}><b>{left}′</b>{[...s].map((x, i) => <BaseTile key={i} base={x} size="sm" />)}<b>{right}′</b></span>;
const p5 = (s: string) => seqLine(s, "5", "3");
const p3 = (s: string) => seqLine(s, "3", "5");
const triplets = (s: string) => (s.match(/.{1,3}/g) ?? []).join(" ");

export function generate(r: () => number): GenQ {
  const kind = B.pick(r, ["tx-template", "tx-template", "tx-coding", "translate", "translate", "dna-protein", "anticodon", "chargaff"] as const);
  switch (kind) {
    case "tx-template": {
      const p = B.randomTranscription(r, { senseCodons: 2 + Math.floor(r() * 2) });
      return { kind: "gen", topic: "transcription", inputHint: "e.g. AUGCCU…",
        prompt: <>Write the mRNA 5′→3′ made from this <b>template</b> strand: {p.writtenFrom === "3" ? p3(p.template) : p5(p.template)}</>,
        answerText: `5′-${p.mrna}-3′`, check: (s) => letters(s) === p.mrna,
        explain: p.writtenFrom === "3" ? "Pair each template base (A→U, T→A, G→C, C→G). The template is already 3′→5′, so the mRNA comes out 5′→3′ in the same order."
          : "The template is written 5′→3′, so flip it to 3′→5′ first, then pair (A→U, T→A, G→C, C→G)." };
    }
    case "tx-coding": {
      const p = B.randomTranscription(r, { senseCodons: 2 + Math.floor(r() * 2) });
      return { kind: "gen", topic: "transcription", inputHint: "e.g. AUGGCA…",
        prompt: <>Write the mRNA 5′→3′ for a gene whose <b>coding</b> (non-template) strand is: {p5(p.coding)}</>,
        answerText: `5′-${p.mrna}-3′`, check: (s) => letters(s) === p.mrna,
        explain: "The mRNA has the same sequence as the coding strand, with U in place of T." };
    }
    case "translate": {
      const m = B.randomMRNA(r, { utr5: 3 + Math.floor(r() * 4), senseCodons: 3 + Math.floor(r() * 2), utr3: 3 });
      const aas = B.translate(m.mrna).aminoAcids;
      return { kind: "gen", topic: "translation", inputHint: "e.g. Met-Pro-Lys-stop",
        prompt: <>Translate this mRNA. Use 3-letter names (e.g. Met-Gly-stop). {p5(m.mrna)}</>,
        answerText: aas.join("-"), check: (s) => sameProtein(s, aas),
        explain: `Start at the first AUG (base ${m.start + 1}), read codons ${B.translate(m.mrna).codons.join(" ")} 5′→3′, and stop at the stop codon.` };
    }
    case "dna-protein": {
      const p = B.randomTranscription(r, { senseCodons: 2 + Math.floor(r() * 2), writtenFrom: "3" });
      const aas = B.translate(p.mrna).aminoAcids;
      return { kind: "gen", topic: "translation", inputHint: "e.g. Met-Pro-Lys-stop",
        prompt: <>What protein does this template DNA code for? (3-letter names) {p3(p.template)}</>,
        answerText: `${aas.join("-")} (mRNA 5′-${p.mrna}-3′)`, check: (s) => sameProtein(s, aas),
        explain: "Two steps: transcribe (A→U, T→A, G→C, C→G), then translate the mRNA from AUG to the stop codon." };
    }
    case "anticodon": {
      const c = B.pick(r, Object.keys(B.CODON_TABLE).filter((x) => !B.isStop(x)));
      const ac = B.anticodon(c);
      return { kind: "gen", topic: "translation", inputHint: "3 letters",
        prompt: <>An mRNA codon is 5′-{c}-3′ ({B.codonToAA(c)}). What is the tRNA anticodon, written 3′→5′?</>,
        answerText: `3′-${ac}-5′`, check: (s) => letters(s) === ac,
        explain: "The anticodon pairs with the codon (A–U, G–C) and runs the opposite way, so writing it 3′→5′ lines it up base-for-base." };
    }
    default: {
      const base = B.pick(r, B.DNA_BASES);
      const pct = 5 * (2 + Math.floor(r() * 8)); // 10–45
      const ans = B.chargaffFrom(base, pct);
      const ask = B.pick(r, B.DNA_BASES.filter((b) => b !== base));
      return { kind: "gen", topic: "structure", inputHint: "a number",
        prompt: <>A double-stranded DNA sample is {pct}% {base}. What percent is {ask}?</>,
        answerText: `${ans[ask]}%`, check: (s) => Number(s.replace(/[^\d.]/g, "")) === ans[ask] && /\d/.test(s),
        explain: `Chargaff: A = T and G = C. ${base} = ${pct}% so its partner is ${pct}%, and the other two share ${100 - 2 * pct}% (${(100 - 2 * pct) / 2}% each).` };
    }
  }
}

/** A "name that mutation" multiple-choice question built from a real generated mutation. */
export function mutationMC(r: () => number): MCQ {
  const types = ["silent", "missense", "nonsense", "frameshift"] as const;
  for (;;) {
    const orf = B.randomORF(r, 4);
    const t = B.pick(r, types);
    const m = B.makeMutation(r, orf, t);
    if (!m) continue;
    return {
      kind: "mc", id: "gen-mut", topic: "mutations", sq: ["10.14"],
      q: `Name that mutation. mRNA before: ${triplets(m.original)} — after: ${triplets(m.mutated)}`,
      choices: ["Silent", "Missense", "Nonsense", "Frameshift"], answer: types.indexOf(t),
      why: (t === "silent" ? "The codon changed but still codes for the same amino acid." : t === "missense" ? "One amino acid was swapped for another." :
        t === "nonsense" ? "A codon became a stop codon, so the protein is cut short." : "A base was added or removed, shifting every codon after it.")
        + ` Protein before: ${m.before.join("-")}. After: ${m.after.join("-")}.`,
    };
  }
}

function nextQ(r: () => number): ExamQ {
  const x = r();
  if (x < 0.38) return { kind: "mc", q: B.pick(r, BANK.filter((q): q is MCQ => q.kind === "mc")) };
  if (x < 0.52) return { kind: "short", q: B.pick(r, BANK.filter((q): q is ShortQ => q.kind === "short")) };
  if (x < 0.62) return { kind: "mc", q: mutationMC(r) };
  return generate(r);
}

// ---------- the exam screen ----------

const TIME = 10 * 60;

export default function Exam({ onExit, onPlay }: { onExit: () => void; onPlay: (id: LevelId) => void }) {
  const [mode, setMode] = useState<"menu" | "timed" | "practice" | "done">("menu");
  const r = useMemo(() => B.rng(), []);
  const [q, setQ] = useState<ExamQ>(() => nextQ(r));
  const [answered, setAnswered] = useState<null | boolean>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [stats, setStats] = useState({ score: 0, right: 0, total: 0, streak: 0, best: 0 });
  const [missed, setMissed] = useState<Record<string, number>>({});
  const [left, setLeft] = useState(TIME);
  const statsRef = useRef(stats); statsRef.current = stats;

  useEffect(() => {
    if (mode !== "timed") return;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) { clearInterval(t); end(); return 0; }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (m: "timed" | "practice") => {
    setStats({ score: 0, right: 0, total: 0, streak: 0, best: 0 }); setMissed({}); setLeft(TIME);
    fresh(); setMode(m);
  };
  const fresh = () => { setQ(nextQ(r)); setAnswered(null); setPicked(null); setInput(""); setRevealed(false); };
  const end = () => { recordExam(statsRef.current.score, statsRef.current.best); setMode("done"); };

  const mark = (ok: boolean, topic: Topic) => {
    setAnswered(ok);
    recordTopic(topic, ok);
    play(ok ? "good" : "bad");
    setStats((s) => {
      const streak = ok ? s.streak + 1 : 0;
      return { score: s.score + (ok ? 10 + Math.min(streak - 1, 5) * 2 : 0), right: s.right + (ok ? 1 : 0), total: s.total + 1, streak, best: Math.max(s.best, streak) };
    });
    if (!ok) setMissed((m) => ({ ...m, [topic]: (m[topic] ?? 0) + 1 }));
  };

  if (mode === "menu") return (
    <div className="level">
      <ExamHead onExit={onExit} />
      <section className="card">
        <h2>Exam mode</h2>
        <p>A mixed review of every study question from Chapters 9 and 10: multiple choice, short answers you mark yourself, and endless fresh transcription, translation, mutation and Chargaff problems.</p>
        <p className="muted">Correct answers in a row build a streak bonus. Topics you miss are tracked so you can replay those stations.</p>
        <div className="row">
          <button className="btn primary big" onClick={() => begin("timed")} autoFocus>⏱ Timed: 10 minutes</button>
          <button className="btn big" onClick={() => begin("practice")}>♾ Practice (no timer)</button>
        </div>
      </section>
    </div>
  );

  if (mode === "done") {
    const weak = Object.entries(missed).sort((a, b) => b[1] - a[1]) as [Topic, number][];
    return (
      <div className="level">
        <ExamHead onExit={onExit} />
        <section className="card done">
          <h2>Exam results</h2>
          <p className="big-score">{stats.score} points</p>
          <p>{stats.right} of {stats.total} right{stats.total ? ` (${Math.round((100 * stats.right) / stats.total)}%)` : ""} · best streak {stats.best}</p>
          {weak.length ? <>
            <h3>Review these</h3>
            <ul className="weak-list">{weak.map(([t, n]) => (
              <li key={t}><span>{TOPICS[t].name} <span className="muted">({n} missed)</span></span>
                <button className="btn small" onClick={() => onPlay(TOPICS[t].level)}>Replay station</button></li>))}</ul>
          </> : stats.total > 0 && <p>No misses. Great work!</p>}
          <div className="row"><button className="btn primary" onClick={() => setMode("menu")}>Try again</button><button className="btn" onClick={onExit}>Cell map</button></div>
        </section>
      </div>
    );
  }

  const topic: Topic = q.kind === "gen" ? q.topic : q.q.topic;
  return (
    <div className="level">
      <ExamHead onExit={onExit} extra={<>
        {mode === "timed" && <span className={`timer ${left < 60 ? "low" : ""}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
        <span className="score">{stats.score} pts</span></>} />
      <section className="card exam-card">
        <p className="muted small">Q{stats.total + (answered === null ? 1 : 0)} · {TOPICS[topic].name} · streak {stats.streak}🔥</p>

        {q.kind === "mc" && <MCView q={q.q} picked={picked} onChoose={(k) => { if (picked === null) { setPicked(k); mark(k === q.q.answer, q.q.topic); } }} />}

        {q.kind === "short" && <>
          <p className="q">{q.q.q}</p>
          <textarea rows={3} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your answer, then compare" disabled={revealed} aria-label="Your answer" />
          {!revealed ? <button className="btn" onClick={() => setRevealed(true)}>Show model answer</button> : <>
            <p className="model"><b>Model answer:</b> {q.q.model}</p>
            {answered === null && <div className="row"><span>Did you get the key points?</span>
              <button className="btn good" onClick={() => mark(true, q.q.topic)}>Yes ✓</button>
              <button className="btn bad" onClick={() => mark(false, q.q.topic)}>Not quite ✗</button></div>}
          </>}
        </>}

        {q.kind === "gen" && <>
          <p className="q">{q.prompt}</p>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (answered === null && input.trim()) mark(q.check(input), q.topic); }}>
            <input className="answer" value={input} onChange={(e) => setInput(e.target.value)} placeholder={q.inputHint} disabled={answered !== null}
              aria-label="Your answer" autoCapitalize="characters" autoComplete="off" spellCheck={false} autoFocus />
            <button className="btn primary" disabled={answered !== null}>Check</button>
          </form>
          {q.topic === "translation" && <CodonTableButton />}
          {answered !== null && <p className={`why ${answered ? "good" : "bad"}`}>{answered ? "✓ Right! " : `✗ Answer: ${q.answerText}. `}{q.explain}</p>}
        </>}

        <div className="row">
          {answered !== null && <button className="btn primary" onClick={fresh} autoFocus>Next question →</button>}
          <button className="btn ghost" onClick={end}>End exam</button>
        </div>
      </section>
    </div>
  );
}

function ExamHead({ onExit, extra }: { onExit: () => void; extra?: ReactNode }) {
  return (
    <header className="level-head">
      <button className="btn ghost" onClick={onExit} aria-label="Back to the cell map">← Map</button>
      <div className="level-title"><span className="level-num">8</span>Exam mode<small>Whole cell</small></div>
      <div className="exam-extra">{extra}</div>
    </header>
  );
}
