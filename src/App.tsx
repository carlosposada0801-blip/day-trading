import { useEffect, useState, type ComponentType } from "react";
import LevelShell, { Stars, type LevelDef, type PlayApi } from "./components/LevelShell";
import { LEVEL_CHECKS } from "./content/questions";
import DoubleHelix, { helixDef } from "./levels/DoubleHelix";
import Exam from "./levels/Exam";
import Mutation, { mutationDef } from "./levels/Mutation";
import Nucleotide, { nucleotideDef } from "./levels/Nucleotide";
import Replication, { replicationDef } from "./levels/Replication";
import Splice, { spliceDef } from "./levels/Splice";
import Ribosome, { ribosomeDef } from "./levels/Ribosome";
import Transcription, { transcriptionDef } from "./levels/Transcription";
import { dayStreak, resetProgress, setSound, useProgress, type LevelId } from "./store";

interface Station { id: LevelId; num: number; title: string; where: "Nucleus" | "Nuclear pore" | "Cytoplasm"; blurb: string; x: number; y: number;
  level?: { def: LevelDef; Play: ComponentType<{ api: PlayApi }> } }

// x/y = position on the cell map, in % of the map box
export const STATIONS: Station[] = [
  { id: "nucleotide", num: 1, title: "Nucleotide builder", where: "Nucleus", blurb: "Build DNA's building blocks", x: 25, y: 44, level: { def: nucleotideDef, Play: Nucleotide } },
  { id: "helix", num: 2, title: "Double helix", where: "Nucleus", blurb: "Pair bases, antiparallel strands", x: 31, y: 22, level: { def: helixDef, Play: DoubleHelix } },
  { id: "replication", num: 3, title: "Replication factory", where: "Nucleus", blurb: "Copy DNA with enzymes", x: 49, y: 18, level: { def: replicationDef, Play: Replication } },
  { id: "transcription", num: 4, title: "Transcription", where: "Nucleus", blurb: "DNA → mRNA", x: 41, y: 42, level: { def: transcriptionDef, Play: Transcription } },
  { id: "splice", num: 5, title: "Splice shop", where: "Nucleus", blurb: "Cap, tail, cut introns", x: 52, y: 56, level: { def: spliceDef, Play: Splice } },
  { id: "ribosome", num: 6, title: "Ribosome", where: "Cytoplasm", blurb: "mRNA → protein", x: 80, y: 46, level: { def: ribosomeDef, Play: Ribosome } },
  { id: "mutation", num: 7, title: "Mutation lab", where: "Cytoplasm", blurb: "Silent, missense, nonsense, frameshift", x: 70, y: 78, level: { def: mutationDef, Play: Mutation } },
  { id: "exam", num: 8, title: "Exam mode", where: "Cytoplasm", blurb: "Timed mixed review", x: 40, y: 83 },
];

type Theme = "auto" | "light" | "dark";
const THEME_KEY = "gene-to-protein.theme";

function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => { try { return (localStorage.getItem(THEME_KEY) as Theme) || "auto"; } catch { return "auto"; } });
  useEffect(() => {
    if (theme === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }, [theme]);
  return [theme, setTheme];
}

export default function App() {
  const [open, setOpen] = useState<LevelId | null>(null);
  const [theme, setTheme] = useTheme();
  const p = useProgress();
  useEffect(() => { window.scrollTo(0, 0); }, [open]);

  const station = STATIONS.find((s) => s.id === open);
  if (open === "exam") return <main className="app"><Exam onExit={() => setOpen(null)} onPlay={(id) => setOpen(id)} /></main>;
  if (station?.level) {
    const i = STATIONS.indexOf(station);
    const next = STATIONS.slice(i + 1).find((s) => s.level || s.id === "exam");
    return (
      <main className="app">
        <LevelShell key={station.id} def={station.level.def} Play={station.level.Play} checks={LEVEL_CHECKS[station.id]}
          onExit={() => setOpen(null)} onNext={next ? () => setOpen(next.id) : undefined} />
      </main>
    );
  }

  const totalStars = Object.values(p.levels).reduce((n, l) => n + (l?.stars ?? 0), 0);
  const streak = dayStreak(p);
  return (
    <main className="app">
      <header className="top">
        <div>
          <h1>Gene <span aria-hidden="true">→</span> Protein</h1>
          <p className="muted">From DNA in the nucleus to protein in the cytoplasm. Tap a station.</p>
        </div>
        <div className="top-stats">
          <span title="Stars earned">★ {totalStars}</span>
          <span title="Days in a row">🔥 {streak} day{streak === 1 ? "" : "s"}</span>
          {p.examHigh > 0 && <span title="Exam high score">🏆 {p.examHigh}</span>}
        </div>
      </header>

      <div className="cell-map" role="img" aria-label="Map of a cell: the nucleus holds stations 1 to 5, the cytoplasm holds stations 6 to 8.">
        <div className="cell-membrane" />
        <div className="nucleus"><span className="region-name">Nucleus</span></div>
        <span className="pore" style={{ left: "65.5%", top: "44%" }} title="Nuclear pore" />
        <span className="region-name cyto">Cytoplasm</span>
        <svg className="path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={STATIONS.flatMap((s) => (s.id === "ribosome" ? ["65.5,44", `${s.x},${s.y}`] : [`${s.x},${s.y}`])).join(" ")} />
        </svg>
        {STATIONS.map((s) => {
          const rec = p.levels[s.id];
          return (
            <button key={s.id} className={`station ${s.level || s.id === "exam" ? "" : "soon"}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}
              onClick={() => (s.level || s.id === "exam") && setOpen(s.id)} aria-label={`Station ${s.num}: ${s.title}`} tabIndex={-1}>
              <span className="station-num">{s.num}</span>
              <span className="station-name">{s.title}</span>
              {rec && s.id !== "exam" && <Stars n={rec.stars} />}
            </button>
          );
        })}
      </div>

      <ol className="station-list">
        {STATIONS.map((s) => {
          const rec = p.levels[s.id];
          const ready = !!s.level || s.id === "exam";
          return (
            <li key={s.id}>
              <button className={`station-row ${ready ? "" : "soon"}`} onClick={() => ready && setOpen(s.id)} disabled={!ready}>
                <span className="station-num">{s.num}</span>
                <span className="station-text"><b>{s.title}</b><small>{s.where} · {s.blurb}</small></span>
                <span className="station-meta">
                  {!ready ? <span className="pill">coming soon</span> : s.id === "exam" ? (p.examHigh ? <span className="pill">best {p.examHigh}</span> : null)
                    : rec ? <><Stars n={rec.stars} /><small>best {rec.best}</small></> : <span className="pill new">new</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <footer className="settings">
        <label><input type="checkbox" checked={p.settings.sound} onChange={(e) => setSound(e.target.checked)} /> Sound effects</label>
        <label>Theme <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
          <option value="auto">Match device</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <ResetButton />
      </footer>
    </main>
  );
}

function ResetButton() {
  const [sure, setSure] = useState(false);
  if (!sure) return <button className="btn small ghost" onClick={() => setSure(true)}>Reset progress</button>;
  return <span className="row">Erase all stars and scores?
    <button className="btn small bad" onClick={() => { resetProgress(); setSure(false); }}>Yes, reset</button>
    <button className="btn small" onClick={() => setSure(false)}>Cancel</button></span>;
}
