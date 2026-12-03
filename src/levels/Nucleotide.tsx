import { useMemo, useState } from "react";
import * as B from "../bio";
import { BaseTile } from "../components/Base";
import { Draggable } from "../components/drag";
import type { LevelDef, PlayApi } from "../components/LevelShell";

export const nucleotideDef: LevelDef = {
  id: "nucleotide", num: 1, title: "Nucleotide builder", where: "Nucleus",
  intro: [
    "DNA and RNA are chains of nucleotides. A nucleotide is the monomer (building block).",
    "Each nucleotide has 3 parts: a phosphate group, a 5-carbon sugar, and a nitrogenous base.",
    "The sugar's carbons are numbered 1′ to 5′. The base hangs off the 1′ carbon, the phosphate off the 5′ carbon, and the 3′ carbon has an OH where the next nucleotide joins.",
    "DNA's sugar (deoxyribose) has just H on the 2′ carbon; RNA's sugar (ribose) has OH there. DNA uses T; RNA uses U.",
  ],
  art: <NucArt />,
};

function NucArt() {
  return (
    <svg viewBox="0 0 200 110" className="art">
      <circle cx="30" cy="40" r="20" className="part-p" /><text x="30" y="45" className="art-letter">P</text>
      <line x1="50" y1="42" x2="72" y2="50" className="bond" />
      <polygon points="100,28 126,46 116,76 84,76 74,46" className="part-s" /><text x="100" y="60" className="art-small">sugar</text>
      <line x1="126" y1="50" x2="146" y2="50" className="bond" />
      <rect x="146" y="32" width="40" height="36" rx="8" className="b-A-fill" /><text x="166" y="55" className="art-letter">A</text>
      <text x="30" y="80" className="art-small">phosphate</text><text x="166" y="86" className="art-small">base</text>
    </svg>
  );
}

type Part = "P" | "S" | "B";
const PART_NAME: Record<Part, string> = { P: "Phosphate", S: "Sugar", B: "Base" };
const PART_WHY: Record<Part, string> = {
  P: "The phosphate attaches to the sugar's 5′ carbon (the left side here).",
  S: "The sugar is the center: both the phosphate and the base attach to it.",
  B: "The base attaches to the sugar's 1′ carbon (the right side here).",
};

/** Carbon positions on the sugar picture, in % of the box. */
const CARBONS: { c: 1 | 2 | 3 | 4 | 5; x: number; y: number }[] = [
  { c: 1, x: 80, y: 46 }, { c: 2, x: 67, y: 84 }, { c: 3, x: 33, y: 84 }, { c: 4, x: 20, y: 46 }, { c: 5, x: 13, y: 12 },
];

export default function Nucleotide({ api }: { api: PlayApi }) {
  const [stage, setStage] = useState<"build" | "carbons" | "swap" | "sort">("build");
  return (
    <section className="play">
      {stage === "build" && <Build api={api} onDone={() => { setStage("carbons"); api.info("Now number the sugar's carbons."); }} />}
      {stage === "carbons" && <Carbons api={api} onDone={() => { setStage("swap"); api.info("Next: turn a DNA nucleotide into an RNA nucleotide."); }} />}
      {stage === "swap" && <Swap api={api} onDone={() => { setStage("sort"); api.info("Last: sort the bases."); }} />}
      {stage === "sort" && <Sort api={api} />}
    </section>
  );
}

function Build({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const [placed, setPlaced] = useState<Partial<Record<Part, boolean>>>({});
  const [sel, setSel] = useState<Part | null>(null);
  const drop = (part: Part, zone: Part) => {
    setSel(null);
    if (placed[zone]) return;
    if (part !== zone) { api.bad(`${PART_NAME[part]} doesn't go there. ${PART_WHY[part]}`, "nucleotides"); return; }
    const next = { ...placed, [zone]: true };
    setPlaced(next);
    api.good(`${PART_NAME[part]} in place.`);
    if (next.P && next.S && next.B) { api.good("A complete nucleotide: phosphate + sugar + base. This is the monomer of DNA and RNA.", 15); setTimeout(onDone, 900); }
  };
  return (
    <>
      <p className="instructions">Build a nucleotide: drag each part into place (or tap a part, then a spot).</p>
      <div className="nuc-build">
        {(["P", "S", "B"] as Part[]).map((z, i) => (
          <div key={z} className="nuc-zone-wrap">
            {i > 0 && <span className={`nuc-bond ${placed[z] && placed[(["P", "S", "B"] as Part[])[i - 1]] ? "on" : ""}`} />}
            <button className={`nuc-zone z-${z} ${placed[z] ? "filled" : ""}`} data-drop={`z-${z}`} onClick={() => sel && drop(sel, z)}
              aria-label={placed[z] ? PART_NAME[z] : `Empty spot ${i + 1}`}>
              {placed[z] ? (z === "B" ? <BaseTile base="A" size="lg" /> : <span>{z === "P" ? "P" : "sugar"}</span>) : "?"}
            </button>
          </div>
        ))}
      </div>
      <div className="base-pad">
        {(["B", "P", "S"] as Part[]).filter((p) => !placed[p]).map((p) => (
          <Draggable key={p} className={`pad-btn part-chip c-${p}`} ghost={PART_NAME[p]} ghostClass="label-ghost" selected={sel === p}
            label={<span>{PART_NAME[p]}</span>} ariaLabel={PART_NAME[p]}
            onTap={() => setSel(sel === p ? null : p)} onDrop={(t) => t.startsWith("z-") && drop(p, t.slice(2) as Part)} />
        ))}
      </div>
      <div className="row"><button className="btn small" onClick={() => api.hint("Phosphate on the left (5′ carbon), sugar in the middle, base on the right (1′ carbon).")}>💡 Hint (−5)</button></div>
    </>
  );
}

function Carbons({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const [done, setDone] = useState<number[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const order = useMemo(() => [3, 5, 1, 4, 2], []);
  const drop = (label: number, c: number) => {
    setSel(null);
    if (done.includes(c)) return;
    if (label !== c) {
      api.bad(`That spot is the ${c}′ carbon, not ${label}′. Count from 1′ (bonded to the base) around the ring away from the oxygen; 5′ sticks out of the ring and holds the phosphate.`, "nucleotides");
      return;
    }
    const next = [...done, c];
    setDone(next);
    const g = B.carbonGroup(c as 1 | 2 | 3 | 4 | 5, "DNA");
    api.good(c === 4 ? "4′ carbon: part of the ring, bonded to the 5′ carbon." : `${c}′ carbon holds the ${g === "H" ? "H (in DNA; RNA has OH)" : g}.`);
    if (next.length === 5) { api.good("All five carbons numbered!", 15); setTimeout(onDone, 900); }
  };
  return (
    <>
      <p className="instructions">Number the carbons of deoxyribose: drag 1′–5′ onto the dots (or tap a label, then a dot).</p>
      <div className="sugar-box">
        <svg viewBox="0 0 100 100" className="sugar-svg" aria-hidden="true">
          <polygon points="50,22 80,46 67,84 33,84 20,46" className="part-s" />
          <line x1="20" y1="46" x2="13" y2="12" className="bond" />
          <text x="50" y="18" className="ring-o">O</text>
        </svg>
        {CARBONS.map(({ c, x, y }) => {
          const on = done.includes(c);
          const g = B.carbonGroup(c, "DNA");
          return (
            <button key={c} className={`carbon ${on ? "on" : ""}`} style={{ left: `${x}%`, top: `${y}%` }} data-drop={`c-${c}`}
              onClick={() => sel !== null && drop(sel, c)} aria-label={on ? `${c} prime carbon` : "Unlabeled carbon"}>
              {on ? `${c}′` : ""}
              {on && c !== 4 && <span className={`carbon-group g-${c}`}>{g === "base" ? "→ base" : g === "phosphate" ? "← phosphate" : g}</span>}
            </button>
          );
        })}
      </div>
      <div className="base-pad">
        {order.filter((c) => !done.includes(c)).map((c) => (
          <Draggable key={c} className="pad-btn label-chip" ghost={`${c}′`} ghostClass="label-ghost" selected={sel === c}
            label={<span className="end-chip">{c}′</span>} ariaLabel={`${c} prime label`}
            onTap={() => setSel(sel === c ? null : c)} onDrop={(t) => t.startsWith("c-") && drop(c, Number(t.slice(2)))} />
        ))}
      </div>
      <div className="row"><button className="btn small" onClick={() => api.hint("1′ is the ring carbon right of the oxygen. Go around: 2′, 3′, 4′. 5′ is outside the ring.")}>💡 Hint (−5)</button></div>
    </>
  );
}

type SwapPart = "P" | "O" | "C3" | "C2" | "base";
function Swap({ api, onDone }: { api: PlayApi; onDone: () => void }) {
  const [c2, setC2] = useState<"H" | "OH">("H");
  const [base, setBase] = useState<"T" | "U">("T");
  const tap = (p: SwapPart) => {
    if (p === "C2") {
      if (c2 === "OH") return;
      setC2("OH"); api.good("2′ H → OH: deoxyribose becomes ribose. (\"Deoxy\" = missing an oxygen.)");
      if (base === "U") finish();
    } else if (p === "base") {
      if (base === "U") return;
      setBase("U"); api.good("T → U: RNA uses uracil instead of thymine.");
      if (c2 === "OH") finish();
    } else if (p === "C3") api.bad("Both DNA and RNA have OH on the 3′ carbon. That's where the next nucleotide attaches.", "nucleotides");
    else if (p === "P") api.bad("Both DNA and RNA nucleotides have a phosphate on the 5′ carbon.", "nucleotides");
    else api.bad("Both sugars are five-carbon rings with an oxygen. The difference is what's on the 2′ carbon.", "nucleotides");
  };
  const finish = () => { api.good("Now it's an RNA nucleotide: ribose (2′ OH) + uracil.", 15); setTimeout(onDone, 1100); };
  return (
    <>
      <p className="instructions">This is a <b>DNA</b> nucleotide. Make it an <b>RNA</b> nucleotide: find the 2 differences and tap them.</p>
      <div className="swap" role="group" aria-label="Nucleotide parts">
        <button className="swap-part sp-P" onClick={() => tap("P")}>P<small>5′ phosphate</small></button>
        <div className="swap-sugar">
          <button className="swap-part sp-O" onClick={() => tap("O")}>O<small>ring</small></button>
          <span className="sugar-name">{c2 === "H" ? "deoxyribose" : "ribose"}</span>
          <div className="swap-groups">
            <button className="swap-part sp-C3" onClick={() => tap("C3")}>OH<small>on 3′</small></button>
            <button className={`swap-part sp-C2 ${c2 === "OH" ? "changed" : ""}`} onClick={() => tap("C2")}>{c2}<small>on 2′</small></button>
          </div>
        </div>
        <button className={`swap-part sp-base ${base === "U" ? "changed" : ""}`} onClick={() => tap("base")} aria-label={`Base ${base}`}><BaseTile base={base} size="lg" /><small>base on 1′</small></button>
      </div>
      <div className="row"><button className="btn small" onClick={() => api.hint("One difference is in the sugar (which carbon?), one is in the base.")}>💡 Hint (−5)</button></div>
    </>
  );
}

function Sort({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [cards] = useState(() => {
    const a = ["A", "G", "C", "T", "U", "G", "C", "A"];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  });
  const [where, setWhere] = useState<Record<number, "purine" | "pyrimidine">>({});
  const [sel, setSel] = useState<number | null>(null);
  const drop = (i: number, bin: "purine" | "pyrimidine") => {
    setSel(null);
    if (where[i]) return;
    const b = cards[i];
    const right = B.isPurine(b) ? "purine" : "pyrimidine";
    if (bin !== right) {
      api.bad(`${b} is a ${right} (${B.ringCount(b)} ring${B.ringCount(b) > 1 ? "s" : ""}). Purines are A and G (2 rings, "Pure As Gold"); pyrimidines are C, T and U (1 ring).`, "bases");
      return;
    }
    const next = { ...where, [i]: bin };
    setWhere(next);
    api.good(`${b}: ${bin}, ${B.ringCount(b)} ring${B.ringCount(b) > 1 ? "s" : ""}.`);
    if (Object.keys(next).length === cards.length) { api.good("All sorted! A purine always pairs with a pyrimidine, so the helix stays the same width.", 15); setTimeout(api.finish, 1300); }
  };
  return (
    <>
      <p className="instructions">Sort each base: drag it into a bin (or tap a base, then a bin).</p>
      <div className="base-pad">
        {cards.map((b, i) => !where[i] && (
          <Draggable key={i} className="pad-btn" ghost={b} ghostClass={`base b-${b} base-lg`} selected={sel === i}
            label={<BaseTile base={b} size="lg" />} ariaLabel={`Base ${b}`}
            onTap={() => setSel(sel === i ? null : i)} onDrop={(t) => (t === "purine" || t === "pyrimidine") && drop(i, t)} />
        ))}
      </div>
      <div className="bins">
        {(["purine", "pyrimidine"] as const).map((bin) => (
          <button key={bin} className="bin" data-drop={bin} onClick={() => sel !== null && drop(sel, bin)}>
            <b>{bin === "purine" ? "Purines" : "Pyrimidines"}</b><small>{bin === "purine" ? "2 rings" : "1 ring"}</small>
            <span className="bin-items">{cards.map((b, i) => where[i] === bin && <BaseTile key={i} base={b} />)}</span>
          </button>
        ))}
      </div>
    </>
  );
}
