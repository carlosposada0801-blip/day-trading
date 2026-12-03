import { useCallback, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { byId, type MCQ, type Topic } from "../content/questions";
import { play } from "../sound";
import { recordLevel, recordTopic, type LevelId } from "../store";

export interface PlayApi {
  /** A correct step. */
  good: (msg?: string, points?: number) => void;
  /** A mistake, with a 1–2 sentence explanation of why. */
  bad: (why: string, topic?: Topic) => void;
  /** Show a hint; costs points. */
  hint: (text: string, cost?: number) => void;
  /** Neutral message (instructions, what just happened). */
  info: (msg: string) => void;
  /** Hands-on part finished: move on to the check questions. */
  finish: () => void;
}

export interface LevelDef {
  id: LevelId;
  num: number;
  title: string;
  where: string;
  intro: string[];
  art: ReactNode;
}

type Msg = { kind: "good" | "bad" | "hint" | "info"; text: string; n: number };

export function stars(mistakes: number, hints: number, checkRight: number, checkTotal: number) {
  const pct = checkTotal ? checkRight / checkTotal : 1;
  if (mistakes <= 2 && hints <= 1 && pct >= 0.8) return 3;
  if (mistakes <= 6 && pct >= 0.6) return 2;
  return 1;
}

export function Stars({ n, of = 3 }: { n: number; of?: number }) {
  return <span className="stars" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <span key={i} className={i < n ? "star on" : "star"}>★</span>)}</span>;
}

export function Feedback({ msg }: { msg: Msg | null }) {
  return (
    <div className={`feedback ${msg ? `fb-${msg.kind}` : ""}`} role="status" aria-live="polite">
      {msg && <span key={msg.n} className="fb-text">{msg.kind === "good" ? "✓ " : msg.kind === "bad" ? "✗ " : msg.kind === "hint" ? "💡 " : ""}{msg.text}</span>}
    </div>
  );
}

export default function LevelShell({ def, Play, checks, onExit, onNext }: {
  def: LevelDef; Play: ComponentType<{ api: PlayApi }>; checks: string[]; onExit: () => void; onNext?: () => void;
}) {
  const [phase, setPhase] = useState<"intro" | "play" | "check" | "done">("intro");
  const [msg, setMsg] = useState<Msg | null>(null);
  const [score, setScore] = useState(0);
  const tally = useRef({ mistakes: 0, hints: 0 });
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<{ stars: number; score: number; right: number; total: number } | null>(null);
  const n = useRef(0);

  const say = useCallback((kind: Msg["kind"], text: string) => setMsg({ kind, text, n: ++n.current }), []);
  const api = useMemo<PlayApi>(() => ({
    good: (m, points = 10) => { setScore((s) => s + points); if (m) say("good", m); play("good"); },
    bad: (why, topic) => { tally.current.mistakes++; setScore((s) => Math.max(0, s - 2)); say("bad", why); play("bad"); if (topic) recordTopic(topic, false); },
    hint: (text, cost = 5) => { tally.current.hints++; setScore((s) => Math.max(0, s - cost)); say("hint", `${text} (−${cost} pts)`); },
    info: (m) => say("info", m),
    finish: () => { setMsg(null); setPhase("check"); },
  }), [say]);

  const restart = () => {
    tally.current = { mistakes: 0, hints: 0 };
    setScore(0); setMsg(null); setResult(null); setRun((r) => r + 1); setPhase("play");
  };

  const finishChecks = (right: number, total: number) => {
    const final = score + right * 15;
    const st = stars(tally.current.mistakes, tally.current.hints, right, total);
    recordLevel(def.id, st, final);
    setResult({ stars: st, score: final, right, total });
    play("star");
    setPhase("done");
  };

  return (
    <div className="level">
      <header className="level-head">
        <button className="btn ghost" onClick={onExit} aria-label="Back to the cell map">← Map</button>
        <div className="level-title"><span className="level-num">{def.num}</span>{def.title}<small>{def.where}</small></div>
        <div className="score" aria-label={`Score ${score}`}>{score} pts</div>
      </header>

      {phase === "intro" && (
        <section className="intro card">
          <div className="intro-art" aria-hidden="true">{def.art}</div>
          <div>
            {def.intro.map((p, i) => <p key={i}>{p}</p>)}
            <button className="btn primary big" onClick={() => setPhase("play")} autoFocus>Let's play</button>
          </div>
        </section>
      )}

      {phase === "play" && <><Play key={run} api={api} /><Feedback msg={msg} /></>}

      {phase === "check" && (
        <section className="card">
          <h2>Quick check</h2>
          <CheckQuiz ids={checks} onDone={finishChecks} />
        </section>
      )}

      {phase === "done" && result && (
        <section className="card done">
          <h2>Level complete!</h2>
          <Stars n={result.stars} />
          <p className="big-score">{result.score} points</p>
          <p className="muted">Check questions: {result.right} of {result.total} right · Mistakes while playing: {tally.current.mistakes} · Hints: {tally.current.hints}</p>
          {result.stars < 3 && <p className="muted">3 stars: 2 or fewer mistakes, at most 1 hint, and 80%+ on the check.</p>}
          <div className="row">
            <button className="btn" onClick={restart}>Play again</button>
            <button className="btn" onClick={onExit}>Cell map</button>
            {onNext && <button className="btn primary" onClick={onNext}>Next station →</button>}
          </div>
        </section>
      )}
    </div>
  );
}

/** Multiple-choice questions, one at a time, each with a "why". */
export function CheckQuiz({ ids, onDone }: { ids: string[]; onDone: (right: number, total: number) => void }) {
  const qs = useMemo(() => ids.map(byId).filter((q): q is MCQ => q.kind === "mc"), [ids]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const q = qs[i];
  const choose = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    if (ok) setRight((r) => r + 1);
    recordTopic(q.topic, ok);
    play(ok ? "good" : "bad");
  };
  const next = () => {
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); }
    else onDone(right, qs.length);
  };
  return (
    <div className="quiz">
      <p className="muted">Question {i + 1} of {qs.length}</p>
      <MCView q={q} picked={picked} onChoose={choose} />
      {picked !== null && <button className="btn primary" onClick={next} autoFocus>{i + 1 < qs.length ? "Next" : "See results"}</button>}
    </div>
  );
}

export function MCView({ q, picked, onChoose }: { q: MCQ; picked: number | null; onChoose: (k: number) => void }) {
  return (
    <div>
      <p className="q">{q.q}</p>
      <div className="choices">
        {q.choices.map((c, k) => {
          const state = picked === null ? "" : k === q.answer ? "right" : k === picked ? "wrong" : "faded";
          return <button key={k} className={`choice ${state}`} onClick={() => onChoose(k)} disabled={picked !== null}>
            <span className="choice-key">{"ABCD"[k]}</span>{c}</button>;
        })}
      </div>
      {picked !== null && <p className={`why ${picked === q.answer ? "good" : "bad"}`}>{picked === q.answer ? "✓ Right. " : "✗ Not quite. "}{q.why}</p>}
    </div>
  );
}
