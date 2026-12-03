import { useCallback, useMemo, useState } from "react";
import * as B from "../bio";
import { BasePad, BaseTile, useBaseKeys } from "../components/Base";
import type { LevelDef, PlayApi } from "../components/LevelShell";
import { useFollow } from "../components/useFollow";

export const replicationDef: LevelDef = {
  id: "replication", num: 3, title: "Replication factory", where: "Nucleus",
  intro: [
    "Before a cell divides, it copies its DNA. Each old strand is the template for a new one.",
    "Replication starts at origins (A–T rich spots; bacteria have one, eukaryotes have many) and runs both ways, making two replication forks.",
    "A team of enzymes works in order: helicase unzips, single-strand binding proteins and topoisomerase keep things stable, primase makes an RNA primer, DNA polymerase builds, DNA pol I swaps primers for DNA, and ligase seals the gaps.",
    "DNA polymerase only adds to a 3′ end, so new DNA grows 5′→3′. One strand is built smoothly (leading); the other in pieces (lagging, Okazaki fragments).",
  ],
  art: <RepArt />,
};

function RepArt() {
  return (
    <svg viewBox="0 0 200 110" className="art">
      <path d="M5 50 H80 Q110 50 190 15" className="old-line" />
      <path d="M5 60 H80 Q110 60 190 95" className="old-line" />
      <path d="M85 42 Q115 40 170 18" className="new-line" />
      <path d="M95 70 L125 82 M135 86 L165 98" className="new-line" />
      <ellipse cx="84" cy="55" rx="10" ry="14" className="polymerase" />
      <text x="84" y="35" className="art-small">helicase</text>
      <text x="150" y="60" className="art-small">fork →</text>
    </svg>
  );
}

type Tool = "helicase" | "ssb" | "topo" | "primase" | "pol3" | "pol1" | "ligase";
const TOOLS: { id: Tool; name: string; icon: string; desc: string }[] = [
  { id: "helicase", name: "Helicase", icon: "✂️", desc: "unwinds the helix by breaking the hydrogen bonds between base pairs." },
  { id: "ssb", name: "SSB proteins", icon: "🧷", desc: "single-strand binding proteins keep separated strands from snapping back together." },
  { id: "topo", name: "Topoisomerase", icon: "🌀", desc: "relieves the over-twisting (supercoiling) ahead of the fork by cutting and rejoining DNA." },
  { id: "primase", name: "Primase", icon: "🟦", desc: "builds a short RNA primer, giving DNA polymerase a 3′ end to add onto." },
  { id: "pol3", name: "DNA polymerase III", icon: "🏗️", desc: "adds DNA nucleotides to a 3′ end, building the new strand 5′→3′ (and proofreads)." },
  { id: "pol1", name: "DNA polymerase I", icon: "🔁", desc: "removes RNA primers and replaces them with DNA." },
  { id: "ligase", name: "DNA ligase", icon: "🔗", desc: "seals nicks in the sugar-phosphate backbone with phosphodiester bonds." },
];
const tool = (t: Tool) => TOOLS.find((x) => x.id === t)!;

type Phase = "origin" | "helicase" | "unwind" | "primeLead" | "polLead" | "fillLead" | "primeLag" | "placeLag" | "polLag" | "fillLag" | "pol1" | "ligase" | "seal" | "done";

const NEED: Partial<Record<Phase, string>> = {
  helicase: "First the double helix has to be unzipped.",
  unwind: "The open strands need protecting, and the twisting ahead of the fork needs relieving.",
  primeLead: "DNA polymerase can't start a strand from nothing; it needs a starting 3′ end.",
  primeLag: "Every Okazaki fragment needs its own starting 3′ end before DNA polymerase can work.",
  polLead: "The primer is ready; now something must add DNA nucleotides to it.",
  polLag: "The primer is ready; now something must add DNA nucleotides to it.",
  pol1: "The new strands still contain RNA primers that must be swapped for DNA.",
  ligase: "Small breaks (nicks) remain in the sugar-phosphate backbone.",
};

const N = 10;
const LEAD_PRIMER = [0, 1];
const FRAGS = [{ primer: [3, 4], fill: [2, 1, 0], span: [0, 4] }, { primer: [8, 9], fill: [7, 6, 5], span: [5, 9] }];
// nicks are between position i and i+1
const NICKS = [{ strand: "lead" as const, at: 1 }, { strand: "lag" as const, at: 2 }, { strand: "lag" as const, at: 7 }];

function makeOrigin(r: () => number) {
  const at = Array.from({ length: 6 }, () => B.pick(r, ["A", "T"])).join("");
  const gc = () => { const s = Array.from({ length: 6 }, () => B.pick(r, ["G", "C"])); s[Math.floor(r() * 6)] = B.pick(r, ["A", "T"]); return s.join(""); };
  const right = Math.floor(r() * 3);
  return { windows: [0, 1, 2].map((i) => (i === right ? at : gc())), right };
}

export default function Replication({ api }: { api: PlayApi }) {
  const r = useMemo(() => B.rng(), []);
  const [origin] = useState(() => makeOrigin(r));
  const [top] = useState(() => B.randomDNA(r, N)); // parental strand, written 3′→5′ left to right
  const bottom = useMemo(() => B.complementDNA(top), [top]); // parental partner, 5′→3′
  const [phase, setPhase] = useState<Phase>("origin");
  const [unwound, setUnwound] = useState({ ssb: false, topo: false });
  const [tension, setTension] = useState(0);
  const [lead, setLead] = useState<string[]>(Array(N).fill(""));
  const [lag, setLag] = useState<string[]>(Array(N).fill(""));
  const [primers, setPrimers] = useState<{ lead: boolean; lag: [boolean, boolean] }>({ lead: false, lag: [false, false] });
  const [replaced, setReplaced] = useState(false);
  const [frag, setFrag] = useState(0);
  const [sealed, setSealed] = useState<boolean[]>([false, false, false]);

  const open = phase !== "origin" && phase !== "helicase";
  const leadNext = lead.findIndex((x, i) => i >= 2 && !x);
  const lagNext = phase === "fillLag" ? FRAGS[frag].fill.find((i) => !lag[i]) ?? -1 : -1;
  useFollow(".rep-cell.active", `${phase}-${leadNext}-${lagNext}`);

  const pickTool = (t: Tool) => {
    // tension builds if anything else is done after unzipping without topoisomerase
    if (t === "topo" && phase !== "origin" && phase !== "helicase") {
      if (unwound.topo) { api.info("Topoisomerase is already relieving the tension."); return; }
    }
    const tensionUp = () => {
      if (!unwound.topo && phase !== "helicase" && phase !== "origin") {
        const nt = Math.min(100, tension + 30);
        setTension(nt);
        if (nt >= 100) { api.bad("Tension overload! Unwinding twists the DNA ahead of the fork tighter and tighter. Topoisomerase relieves it.", "replication"); return true; }
      }
      return false;
    };
    if (phase === "origin") { api.bad("First find where replication starts: tap the origin.", "replication"); return; }
    if (phase === "helicase") {
      if (t !== "helicase") { api.bad(`Not yet: ${tool(t).name} ${tool(t).desc} ${NEED.helicase}`, "replication"); return; }
      api.good(`Helicase ${tool("helicase").desc} The replication fork opens.`);
      setTension(40); setPhase("unwind");
      api.info("The strands are open. What do they need next? (Watch the tension meter.)");
      return;
    }
    if (phase === "unwind") {
      if (t === "ssb" || t === "topo") {
        const next = { ...unwound, [t]: true };
        setUnwound(next);
        if (t === "topo") setTension(0); else tensionUp();
        api.good(`${tool(t).name}: ${tool(t).desc}`);
        if (next.ssb && next.topo) { setPhase("primeLead"); }
        return;
      }
      if (tensionUp()) return;
      api.bad(`Not yet: ${tool(t).name} ${tool(t).desc} ${NEED.unwind}`, "replication");
      return;
    }
    const expected: Partial<Record<Phase, Tool>> = { primeLead: "primase", polLead: "pol3", primeLag: "primase", polLag: "pol3", pol1: "pol1", ligase: "ligase" };
    const want = expected[phase];
    if (!want) { api.bad(`Finish the current step first. (${tool(t).name} ${tool(t).desc})`, "replication"); return; }
    if (t !== want) {
      const extra = t === "pol3" && (phase === "primeLead" || phase === "primeLag") ? " DNA polymerase can only add to an existing 3′ end." : "";
      api.bad(`Not yet: ${tool(t).name} ${tool(t).desc}${extra} ${NEED[phase] ?? ""}`, "replication");
      return;
    }
    switch (phase) {
      case "primeLead":
        setPrimers((p) => ({ ...p, lead: true }));
        setLead((l) => { const n = l.slice(); LEAD_PRIMER.forEach((i) => (n[i] = B.rnaFor(top[i]))); return n; });
        api.good("Primase lays an RNA primer (notice the U) at the start of the leading strand."); setPhase("polLead"); break;
      case "polLead":
        api.good("DNA polymerase III grabs the primer's 3′ end."); setPhase("fillLead");
        api.info("Build the leading strand toward the fork: tap or type the partner bases. It grows 5′→3′, continuously."); break;
      case "primeLag":
        api.good(`Primase is ready for Okazaki fragment ${frag + 1}.`); setPhase("placeLag");
        api.info(`Tap where the primer should go on fragment ${frag + 1} (the outlined stretch).`); break;
      case "polLag":
        api.good("DNA polymerase III binds the primer's 3′ end."); setPhase("fillLag");
        api.info("Build this fragment. Remember: it can only grow from the primer's 3′ end."); break;
      case "pol1":
        setReplaced(true);
        setLead((l) => { const n = l.slice(); LEAD_PRIMER.forEach((i) => (n[i] = B.pairDNA(top[i]))); return n; });
        setLag((l) => { const n = l.slice(); FRAGS.forEach((f) => f.primer.forEach((i) => (n[i] = B.pairDNA(bottom[i])))); return n; });
        api.good("DNA polymerase I removes each RNA primer and fills in DNA. But it can't join the last bond, so nicks remain."); setPhase("ligase"); break;
      case "ligase":
        api.good("DNA ligase is ready."); setPhase("seal"); api.info("Tap each nick (⚡) to seal it."); break;
    }
  };

  const placeLead = useCallback((b: string) => {
    if (phase !== "fillLead" || leadNext < 0) return;
    const want = B.pairDNA(top[leadNext]);
    if (b !== want) { api.bad(b === "U" ? "DNA polymerase uses T, not U. U is only in RNA (like the primer)." : `Template ${top[leadNext]} pairs with ${want} (A–T, G–C).`, "pairing"); return; }
    const n = lead.slice(); n[leadNext] = b; setLead(n);
    api.good(undefined, 5);
    if (n.findIndex((x, i) => i >= 2 && !x) === -1) {
      api.good("Leading strand done: one primer, built continuously toward the fork.", 15);
      setPhase("primeLag"); setFrag(0);
      api.info("Now the lagging strand. Its new strand must also grow 5′→3′, which here means AWAY from the fork. Pick the first enzyme for Okazaki fragment 1.");
    }
  }, [api, lead, leadNext, phase, top]);

  const placeLag = useCallback((b: string) => {
    if (phase !== "fillLag" || lagNext < 0) return;
    const want = B.pairDNA(bottom[lagNext]);
    if (b !== want) { api.bad(b === "U" ? "DNA polymerase uses T, not U. U is only in RNA (like the primer)." : `Template ${bottom[lagNext]} pairs with ${want} (A–T, G–C).`, "pairing"); return; }
    const n = lag.slice(); n[lagNext] = b; setLag(n);
    api.good(undefined, 5);
    if (FRAGS[frag].fill.every((i) => n[i])) {
      if (frag === 0) {
        api.good("Okazaki fragment 1 done. The fork has moved on, opening more template.", 15);
        setFrag(1); setPhase("primeLag");
      } else {
        api.good("Fragment 2 done. The lagging strand is made of pieces, each started by its own primer.", 15);
        setPhase("pol1");
      }
    }
  }, [api, bottom, frag, lag, lagNext, phase]);

  useBaseKeys(["A", "T", "G", "C", "U"], phase === "fillLead" ? placeLead : placeLag, phase === "fillLead" || phase === "fillLag");

  const tapLagCell = (i: number) => {
    if (phase === "placeLag") {
      const f = FRAGS[frag];
      if (i < f.span[0] || i > f.span[1]) { api.bad(`Work on fragment ${frag + 1}, the outlined stretch.`, "replication"); return; }
      if (f.primer.includes(i)) {
        setPrimers((p) => { const lagP: [boolean, boolean] = [...p.lag]; lagP[frag] = true; return { ...p, lag: lagP }; });
        setLag((l) => { const n = l.slice(); f.primer.forEach((k) => (n[k] = B.rnaFor(bottom[k]))); return n; });
        api.good("Right: the primer goes on the fork side. The new strand's 5′ end is there, so it can grow 5′→3′ leftward, away from the fork.");
        setPhase("polLag");
      } else api.bad("If the primer sat there, DNA polymerase would have to add to the primer's 5′ end, which it can't. This new strand runs 3′←5′, so its 5′ end (the start) is on the fork side (right).", "replication");
      return;
    }
    if (phase === "fillLag" && !lag[i]) {
      const f = FRAGS[frag];
      if (i > f.primer[1] || (frag === 0 && i > f.span[1])) api.bad("That would add to the primer's 5′ end. DNA polymerase can only add to a free 3′-OH, so this fragment grows leftward, away from the fork.", "replication");
      else if (i !== lagNext) api.bad("DNA polymerase adds one nucleotide at a time, right next to the growing 3′ end.", "replication");
    }
  };
  const tapLeadCell = (i: number) => {
    if (phase === "fillLead" && !lead[i] && i !== leadNext) api.bad("DNA polymerase adds one nucleotide at a time to the growing 3′ end, so fill in order toward the fork.", "replication");
  };

  const seal = (k: number) => {
    if (phase !== "seal" || sealed[k]) return;
    const n = sealed.slice(); n[k] = true; setSealed(n);
    api.good("Sealed with a phosphodiester bond.", 5);
    if (n.every(Boolean)) { api.good("No gaps left! Replication of this stretch is complete.", 15); setPhase("done"); }
  };

  const hint = () => {
    const h: Partial<Record<Phase, string>> = {
      origin: "Origins are A–T rich: A–T pairs have only 2 hydrogen bonds, so they're easier to pull apart.",
      helicase: "Which enzyme unzips DNA?", unwind: "Two helpers: one keeps the strands apart, one relieves the twisting.",
      primeLead: "Polymerase needs a primer.", primeLag: "Each fragment needs a primer.", polLead: "Which enzyme builds DNA?", polLag: "Which enzyme builds DNA?",
      fillLead: leadNext >= 0 ? `Template ${top[leadNext]} pairs with ${B.pairDNA(top[leadNext])}.` : "",
      placeLag: "The new lagging strand's 5′ end is on the right, near the fork. Primers go at a strand's 5′ end.",
      fillLag: lagNext >= 0 ? `Template ${bottom[lagNext]} pairs with ${B.pairDNA(bottom[lagNext])}.` : "",
      pol1: "RNA primers must become DNA.", ligase: "What seals nicks?", seal: "Tap the ⚡ marks.",
    };
    if (h[phase]) api.hint(h[phase]!);
  };

  if (phase === "origin") return <Origin api={api} origin={origin} onDone={() => { setPhase("helicase"); }} onHint={hint} />;
  if (phase === "done") return <Daughters api={api} top={top} bottom={bottom} lead={lead} lag={lag} />;

  const fillMode = phase === "fillLead" || phase === "fillLag";
  const cell = (b: string, kind: string, opts: { active?: boolean; outline?: boolean; onClick?: () => void; label?: string } = {}) => (
    <button className={`rep-cell ${kind} ${opts.active ? "active" : ""} ${opts.outline ? "outlined" : ""}`} onClick={opts.onClick} aria-label={opts.label ?? (b || "empty")} tabIndex={opts.onClick ? 0 : -1}>
      {b ? <BaseTile base={b} /> : <span className="slot-dot" />}
    </button>
  );
  const gap = (strand: "lead" | "lag" | "none", i: number) => {
    const k = NICKS.findIndex((n) => n.strand === strand && n.at === i);
    const showNick = k >= 0 && replaced && !sealed[k];
    return <span className="rep-gap">{showNick && <button className={`nick ${phase === "seal" ? "live" : ""}`} onClick={() => seal(k)} aria-label="Nick: tap to seal">⚡</button>}</span>;
  };
  const isPrimer = (strand: "lead" | "lag", i: number) => !replaced && (strand === "lead" ? primers.lead && LEAD_PRIMER.includes(i) : FRAGS.some((f, fi) => primers.lag[fi] && f.primer.includes(i)));

  return (
    <section className="play">
      <p className="instructions">
        {fillMode ? <>Fill the {phase === "fillLead" ? "leading strand" : `fragment ${frag + 1}`}: tap a base or press <kbd>A</kbd> <kbd>T</kbd> <kbd>G</kbd> <kbd>C</kbd>.</> :
          phase === "placeLag" ? `Tap the spot for fragment ${frag + 1}'s primer.` : phase === "seal" ? "Tap each ⚡ nick to seal it." : "Pick the next enzyme from the toolbox."}
      </p>

      <div className="rep-status">
        <div className="tension" aria-label={`Tension ${tension}%`}>
          <span>Twist tension</span>
          <div className="tension-bar"><i style={{ width: `${tension}%` }} className={tension >= 70 ? "hot" : ""} /></div>
        </div>
        <span className="pill">{phase === "unwind" ? `SSBs ${unwound.ssb ? "✓" : "·"} · Topo ${unwound.topo ? "✓" : "·"}` : open ? "Fork open →" : "Helix closed"}</span>
      </div>

      <div className="rep-scroll">
        <div className={`rep ${open ? "open" : ""}`}>
          <div className="rep-row"><span className="row-label">Old strand</span><span className="end-label fixed">3′</span>
            {[...top].map((b, i) => <span key={i} className="rep-wrap">{cell(b, "old")}{gap("none", i)}</span>)}<span className="end-label fixed">5′</span></div>
          {open && <div className="rep-row"><span className="row-label">Leading (new)</span><span className="end-label fixed">5′</span>
            {lead.map((b, i) => <span key={i} className="rep-wrap">{cell(b, isPrimer("lead", i) ? "primer" : b ? "new" : "empty", { active: phase === "fillLead" && i === leadNext, onClick: () => tapLeadCell(i), label: b ? `${b}${isPrimer("lead", i) ? " (RNA primer)" : ""}` : `Empty, pairs with ${top[i]}` })}{gap("lead", i)}</span>)}
            <span className="end-label fixed">3′</span><span className="fork-arrow" aria-hidden="true">→ fork</span></div>}
          {open && <div className="rep-row lag-row"><span className="row-label">Lagging (new)</span><span className="end-label fixed">3′</span>
            {lag.map((b, i) => {
              const f = FRAGS[frag];
              const inFrag = (phase === "placeLag" || phase === "fillLag" || phase === "primeLag" || phase === "polLag") && i >= f.span[0] && i <= f.span[1];
              return <span key={i} className="rep-wrap">{cell(b, isPrimer("lag", i) ? "primer" : b ? "new" : "empty", { active: phase === "fillLag" && i === lagNext, outline: inFrag, onClick: () => tapLagCell(i), label: b ? `${b}${isPrimer("lag", i) ? " (RNA primer)" : ""}` : `Empty, pairs with ${bottom[i]}` })}{gap("lag", i)}</span>;
            })}
            <span className="end-label fixed">5′</span></div>}
          <div className="rep-row"><span className="row-label">Old strand</span><span className="end-label fixed">5′</span>
            {[...bottom].map((b, i) => <span key={i} className="rep-wrap">{cell(b, "old")}{gap("none", i)}</span>)}<span className="end-label fixed">3′</span></div>
        </div>
      </div>
      <p className="muted small rep-legend"><span className="key old" /> old (template) <span className="key new" /> new DNA <span className="key primer" /> RNA primer</p>

      {fillMode && <BasePad bases={["A", "T", "G", "C"]} mode="place" onPick={phase === "fillLead" ? placeLead : placeLag} onDrop={() => {}} />}
      {!fillMode && phase !== "placeLag" && phase !== "seal" && (
        <div className="toolbox" role="group" aria-label="Enzyme toolbox">
          {TOOLS.map((t) => <button key={t.id} className="tool-btn" onClick={() => pickTool(t.id)}><span aria-hidden="true">{t.icon}</span>{t.name}</button>)}
        </div>
      )}
      <div className="row"><button className="btn small" onClick={hint}>💡 Hint (−5)</button></div>
    </section>
  );
}

function Origin({ api, origin, onDone, onHint }: { api: PlayApi; origin: { windows: string[]; right: number }; onDone: () => void; onHint: () => void }) {
  const tap = (i: number) => {
    if (i === origin.right) {
      api.good("Origin found! A–T pairs have 2 hydrogen bonds (G–C has 3), so A–T rich DNA is easiest to open.", 15);
      api.info("Bacteria have one origin; eukaryotic chromosomes have many. Replication runs both ways from each origin. Let's zoom in on one fork. Pick the first enzyme.");
      onDone();
    } else api.bad("This stretch is G–C rich. G–C pairs have 3 hydrogen bonds and are harder to separate. Origins are A–T rich.", "replication");
  };
  return (
    <section className="play">
      <p className="instructions">Where does replication start? Tap the stretch that is the origin of replication.</p>
      <div className="origin-row">
        {origin.windows.map((w, i) => (
          <button key={i} className="origin-win" onClick={() => tap(i)} aria-label={`Stretch ${i + 1}: ${w}`}>
            {[...w].map((b, k) => <BaseTile key={k} base={b} />)}
          </button>
        ))}
      </div>
      <div className="row"><button className="btn small" onClick={onHint}>💡 Hint (−5)</button></div>
    </section>
  );
}

function Daughters({ api, top, bottom, lead, lag }: { api: PlayApi; top: string; bottom: string; lead: string[]; lag: string[] }) {
  const row = (seq: string, kind: "old" | "new", left: string, right: string) => (
    <div className="rep-row"><span className="end-label fixed">{left}</span><span className={`dstrand ${kind}`}>{[...seq].map((b, i) => <BaseTile key={i} base={b} />)}</span><span className="end-label fixed">{right}</span><span className={`pill ${kind}`}>{kind}</span></div>
  );
  return (
    <section className="play">
      <p className="instructions">Two daughter DNA molecules. Compare their strands.</p>
      <div className="rep-scroll"><div className="daughters">
        <div className="card inset"><b>Daughter 1</b>{row(top, "old", "3′", "5′")}{row(lead.join(""), "new", "5′", "3′")}</div>
        <div className="card inset"><b>Daughter 2</b>{row(lag.join(""), "new", "3′", "5′")}{row(bottom, "old", "5′", "3′")}</div>
      </div></div>
      <p>Each daughter has <b>one old strand and one new strand</b>. That's <b>semiconservative</b> replication, shown by Meselson and Stahl (1958). DNA polymerase also proofreads as it goes, so copies are very accurate.</p>
      <button className="btn primary" onClick={api.finish} autoFocus>Finish</button>
    </section>
  );
}
