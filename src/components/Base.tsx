import { useEffect } from "react";
import { Draggable } from "./drag";

const NAMES: Record<string, string> = { A: "adenine", T: "thymine", G: "guanine", C: "cytosine", U: "uracil" };

/** A colored base tile. The letter always shows, so color is never the only cue. */
export function BaseTile({ base, size = "md", dim = false }: { base: string; size?: "sm" | "md" | "lg"; dim?: boolean }) {
  return <span className={`base b-${base || "x"} base-${size} ${dim ? "dim" : ""}`} aria-label={base ? NAMES[base] : "empty"}>{base || " "}</span>;
}

export function Strand({ seq, size = "md" }: { seq: string; size?: "sm" | "md" | "lg" }) {
  return <span className="strand">{[...seq].map((b, i) => <BaseTile key={i} base={b} size={size} />)}</span>;
}

/** Listen for A/T/G/C/U key presses (ignored while typing in a text field). */
export function useBaseKeys(allowed: string[], onBase: (b: string) => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (allowed.includes(k)) { e.preventDefault(); onBase(k); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [allowed, onBase, enabled]);
}

interface PadProps {
  bases: string[];
  /** Tap places directly (sequential building) or selects first (tap a slot to place). */
  mode: "place" | "select";
  selected?: string | null;
  onPick: (b: string) => void;
  onDrop: (b: string, target: string) => void;
  disabled?: boolean;
}

/** The base palette: drag a base onto a slot, tap it, or press its letter key. */
export function BasePad({ bases, mode, selected, onPick, onDrop, disabled }: PadProps) {
  return (
    <div className="base-pad" role="group" aria-label="Bases">
      {bases.map((b) => (
        <Draggable key={b} className="pad-btn" ghost={b} ghostClass={`base b-${b} base-lg`} disabled={disabled}
          selected={mode === "select" && selected === b}
          ariaLabel={`${NAMES[b]} (${b})${mode === "select" ? ", tap then tap a slot" : ""}`}
          label={<><BaseTile base={b} size="lg" /><kbd>{b}</kbd></>}
          onTap={() => onPick(b)} onDrop={(t) => onDrop(b, t)} />
      ))}
    </div>
  );
}
