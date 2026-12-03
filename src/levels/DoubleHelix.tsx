import { useCallback, useMemo, useState } from "react";
import * as B from "../bio";
import { BasePad, BaseTile, useBaseKeys } from "../components/Base";
import { Draggable } from "../components/drag";
import { useFollow } from "../components/useFollow";
import type { LevelDef, PlayApi } from "../components/LevelShell";

export const helixDef: LevelDef = {
  id: "helix", num: 2, title: "Double helix", where: "Nucleus",
  intro: [
    "DNA is two strands twisted into a double helix, like a twisted ladder.",
    "The sides of the ladder are the sugar-phosphate backbone. The rungs are pairs of bases: A always pairs with T (2 hydrogen bonds), and G always pairs with C (3 hydrogen bonds).",
    "The two strands run in opposite directions: one goes 5′→3′, its partner 3′→5′. That's called antiparallel.",
    "Your job: build the partner strand, label its ends, then solve a Chargaff puzzle.",
  ],
  art: <HelixArt />,
};

function HelixArt() {
  const rows = ["AT", "GC", "TA", "CG", "AT"];
  return (
    <svg viewBox="0 0 160 150" className="art">
      {rows.map((p, i) => {
        const y = 15 + i * 28, w = Math.cos(i * 0.9) * 40;
        return (
          <g key={i}>
            <line x1={80 - w} y1={y} x2={80 + w} y2={y} className="rung" strokeDasharray={p === "GC" || p === "CG" ? "3 3" : "6 4"} />
            <circle cx={80 - w} cy={y} r="10" className={`b-${p[0]}-fill`} /><text x={80 - w} y={y + 4} className="art-letter">{p[0]}</text>
            <circle cx={80 + w} cy={y} r="10" className={`b-${p[1]}-fill`} /><text x={80 + w} y={y + 4} className="art-letter">{p[1]}</text>
          </g>
        );
      })}
    </svg>
  );
}

const ROUNDS: { length: number; topLeft: B.End }[] = [{ length: 8, topLeft: "5" }, { length: 10, topLeft: "3" }];
const prime = (e: B.End) => `${e}′`;

export function whyNotPair(top: string, placed: string): string {
  const want = B.pairDNA(top);
  const bonds = B.hydrogenBonds(top, want);
  if (placed === "U") return `U is an RNA base. DNA uses T, and ${top} pairs with ${want} (${bonds} hydrogen bonds).`;
  let extra = "";
  if (B.isPurine(top) && B.isPurine(placed)) extra = " Two purines (2 rings each) are too wide to fit in the helix.";
  else if (B.isPyrimidine(top) && B.isPyrimidine(placed)) extra = " Two pyrimidines (1 ring each) are too narrow to reach across.";
  return `${placed} can't pair with ${top}. ${top} pairs with ${want}, held by ${bonds} hydrogen bonds.${extra}`;
}

export default function DoubleHelix({ api }: { api: PlayApi }) {
  const [round, setRound] = useState(0);
  const r = useMemo(() => B.rng(), []);
  const [tops] = useState(() => ROUNDS.map((rd) => B.randomDNA(r, rd.length)));
  const [stage, setStage] = useState<"pair" | "ends" | "chargaff">("pair");
  const top = tops[round];
  const topLeft = ROUNDS[round].topLeft;
  const [bottom, setBottom] = useState<string[]>(() => Array(tops[0].length).fill(""));
  const [active, setActive] = useState(0);
  const [ends, setEnds] = useState<{ L: string; R: string }>({ L: "", R: "" });
  const [selEnd, setSelEnd] = useState<string | null>(null);

  const firstEmpty = (arr: string[]) => arr.findIndex((x) => !x);
  useFollow(stage === "pair" ? ".slot.active" : ".end-label.box.active", `${round}-${active}-${stage}`);

  const place = useCallback((b: string, i: number) => {
    if (stage !== "pair" || i < 0 || bottom[i]) return;
    const want = B.pairDNA(top[i]);
    if (b !== want) { api.bad(whyNotPair(top[i], b), "pairing"); setActive(i); return; }
    const next = bottom.slice(); next[i] = b;
    setBottom(next);
    api.good(`${top[i]}–${b}: ${B.hydrogenBonds(top[i], b)} hydrogen bonds.`);
    const fe = firstEmpty(next);
    setActive(fe);
    if (fe === -1) { setStage("ends"); api.info("Partner strand complete! Now label its two ends: drag 5′ and 3′ onto the empty end boxes (or tap a label, then a box)."); }
  }, [api, bottom, stage, top]);

  const onKey = useCallback((b: string) => place(b, active >= 0 ? active : firstEmpty(bottom)), [active, bottom, place]);
  useBaseKeys(["A", "T", "G", "C", "U"], onKey, stage === "pair");

  const placeEnd = (label: string, side: "L" | "R") => {
    if (ends[side]) return;
    const want = side === "L" ? B.partnerLeftEnd(topLeft) : topLeft;
    if (label !== want) {
      api.bad(`The strands are antiparallel. The top strand's ${side === "L" ? "left" : "right"} end is ${prime(side === "L" ? topLeft : B.partnerLeftEnd(topLeft))}, so the partner's end right below it must be the opposite: ${prime(want)}.`, "structure");
      return;
    }
    const next = { ...ends, [side]: label };
    setEnds(next);
    setSelEnd(null);
    api.good(`${prime(want)} end labeled.`);
    if (next.L && next.R) {
      if (round + 1 < ROUNDS.length) {
        api.info(`Antiparallel: top runs ${prime(topLeft)}→${prime(B.partnerLeftEnd(topLeft))}, bottom runs ${prime(B.partnerLeftEnd(topLeft))}→${prime(topLeft)}. Next strand!`);
        setTimeout(() => {
          const nr = round + 1;
          setRound(nr); setBottom(Array(tops[nr].length).fill("")); setActive(0); setEnds({ L: "", R: "" }); setStage("pair");
        }, 900);
      } else { setStage("chargaff"); api.info("Both strands built. Last challenge: Chargaff's rule."); }
    }
  };

  const hint = () => {
    if (stage === "pair") { const i = active >= 0 ? active : firstEmpty(bottom); api.hint(`${top[i]} pairs with ${B.pairDNA(top[i])}. A–T and G–C.`); }
    else if (stage === "ends") api.hint(`Antiparallel means opposite: under a ${prime(topLeft)} end goes a ${prime(B.partnerLeftEnd(topLeft))} end.`);
  };

  if (stage === "chargaff") return <Chargaff api={api} r={r} />;

  return (
    <section className="play">
      <p className="instructions">
        {stage === "pair" ? <>Build the partner strand. Drag a base onto a slot, or tap a slot then a base (the glowing slot is next), or press <kbd>A</kbd> <kbd>T</kbd> <kbd>G</kbd> <kbd>C</kbd>.</> : <>Label the partner strand's ends.</>}
        <span className="muted"> Strand {round + 1} of {ROUNDS.length}</span>
      </p>
      <div className="helix-scroll">
        <div className="helix">
          <div className="helix-row">
            <span className="end-label fixed">{prime(topLeft)}</span>
            {[...top].map((b, i) => <div key={i} className="col"><BaseTile base={b} /></div>)}
            <span className="end-label fixed">{prime(B.partnerLeftEnd(topLeft))}</span>
          </div>
          <div className="helix-row rungs" aria-hidden="true">
            <span className="end-label spacer" />
            {[...top].map((b, i) => (
              <div key={i} className="col">
                {bottom[i] && <span className={`rung-lines n${B.hydrogenBonds(b, bottom[i])}`}>{Array.from({ length: B.hydrogenBonds(b, bottom[i]) }, (_, k) => <i key={k} />)}</span>}
              </div>
            ))}
            <span className="end-label spacer" />
          </div>
          <div className="helix-row">
            <EndBox side="L" value={ends.L} active={stage === "ends"} onTap={() => selEnd && placeEnd(selEnd, "L")} />
            {[...top].map((_, i) => (
              <div key={i} className="col">
                <button className={`slot ${i === active && stage === "pair" ? "active" : ""} ${bottom[i] ? "filled" : ""}`} data-drop={`slot-${i}`}
                  aria-label={bottom[i] ? `Position ${i + 1}: ${bottom[i]}` : `Empty position ${i + 1}, pairs with ${top[i]}`}
                  onClick={() => !bottom[i] && setActive(i)}>
                  {bottom[i] ? <BaseTile base={bottom[i]} /> : <span className="slot-dot" />}
                </button>
              </div>
            ))}
            <EndBox side="R" value={ends.R} active={stage === "ends"} onTap={() => selEnd && placeEnd(selEnd, "R")} />
          </div>
        </div>
      </div>
      <p className="muted small">Rungs show hydrogen bonds: 2 lines for A–T, 3 for G–C.</p>

      {stage === "pair" && (
        <BasePad bases={["A", "T", "G", "C"]} mode="place"
          onPick={(b) => place(b, active >= 0 ? active : firstEmpty(bottom))}
          onDrop={(b, t) => t.startsWith("slot-") && place(b, Number(t.slice(5)))} />
      )}
      {stage === "ends" && (
        <div className="base-pad">
          {(["5", "3"] as const).map((e) => (
            <Draggable key={e} className="pad-btn label-chip" ghost={prime(e)} ghostClass="label-ghost" selected={selEnd === e}
              label={<span className="end-chip">{prime(e)}</span>} ariaLabel={`${e} prime label`}
              onTap={() => setSelEnd(selEnd === e ? null : e)}
              onDrop={(t) => (t === "end-L" || t === "end-R") && placeEnd(e, t === "end-L" ? "L" : "R")} />
          ))}
        </div>
      )}
      <div className="row"><button className="btn small" onClick={hint}>💡 Hint (−5)</button></div>
    </section>
  );
}

function EndBox({ side, value, active, onTap }: { side: "L" | "R"; value: string; active: boolean; onTap: () => void }) {
  return (
    <button className={`end-label box ${active && !value ? "active" : ""}`} data-drop={active ? `end-${side}` : undefined}
      onClick={onTap} aria-label={value ? `${value} prime end` : `${side === "L" ? "Left" : "Right"} end, unlabeled`} disabled={!active || !!value}>
      {value ? prime(value as B.End) : "?"}
    </button>
  );
}

function Chargaff({ api, r }: { api: PlayApi; r: () => number }) {
  const [puzzles] = useState(() => {
    const a = 10 + 5 * Math.floor(r() * 7); // 10..40
    const g = 15 + 5 * Math.floor(r() * 6); // 15..40
    return [{ base: "A" as B.DNABase, pct: a }, { base: "G" as B.DNABase, pct: g }];
  });
  const [k, setK] = useState(0);
  const p = puzzles[k];
  const answer = B.chargaffFrom(p.base, p.pct);
  const others = (["A", "T", "G", "C"] as const).filter((b) => b !== p.base);
  const [vals, setVals] = useState<Record<string, string>>({});
  const check = () => {
    const wrong = others.filter((b) => Number(vals[b]) !== answer[b]);
    if (wrong.length) {
      api.bad(`Chargaff: %A = %T and %G = %C, and all four add to 100. Here ${p.base} = ${p.pct}%, so its partner is also ${p.pct}%, and the other two split the remaining ${100 - 2 * p.pct}% equally.`, "structure");
      return;
    }
    api.good(`A ${answer.A}%, T ${answer.T}%, G ${answer.G}%, C ${answer.C}%. Every A has a T partner, every G a C.`, 20);
    if (k + 1 < puzzles.length) { setK(k + 1); setVals({}); } else setTimeout(api.finish, 1200);
  };
  return (
    <section className="play">
      <p className="instructions">Chargaff puzzle {k + 1} of {puzzles.length}: a double-stranded DNA sample is <b>{p.pct}% {p.base}</b>. Fill in the rest.</p>
      <form className="chargaff" onSubmit={(e) => { e.preventDefault(); check(); }}>
        {others.map((b) => (
          <label key={b} className="pct"><BaseTile base={b} /> <input inputMode="numeric" value={vals[b] ?? ""} aria-label={`Percent ${b}`}
            onChange={(e) => setVals({ ...vals, [b]: e.target.value.replace(/[^\d.]/g, "") })} /> %</label>
        ))}
        <button className="btn primary">Check</button>
      </form>
      <div className="row"><button className="btn small" onClick={() => api.hint(`${p.base}'s partner has the same %, and the leftover ${100 - 2 * p.pct}% splits evenly between the other two.`)}>💡 Hint (−5)</button></div>
    </section>
  );
}
