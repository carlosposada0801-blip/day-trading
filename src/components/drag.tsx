// Pointer-event dragging with a tap fallback. A quick tap (no real movement) counts as "select";
// dragging shows a ghost and drops on the element under the finger marked with data-drop.
import { useEffect, useRef, type ReactNode } from "react";

interface DraggableProps {
  label: ReactNode;
  /** Text shown in the drag ghost. */
  ghost: string;
  ghostClass?: string;
  className?: string;
  onDrop: (targetId: string) => void;
  onTap: () => void;
  ariaLabel?: string;
  disabled?: boolean;
  selected?: boolean;
}

export function Draggable({ label, ghost, ghostClass = "", className = "", onDrop, onTap, ariaLabel, disabled, selected }: DraggableProps) {
  const ignoreClick = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    const startX = e.clientX, startY = e.clientY;
    let ghostEl: HTMLDivElement | null = null;
    let hover: Element | null = null;
    const move = (ev: PointerEvent) => {
      if (!ghostEl && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 8) {
        ghostEl = document.createElement("div");
        ghostEl.className = `drag-ghost ${ghostClass}`;
        ghostEl.textContent = ghost;
        document.body.appendChild(ghostEl);
      }
      if (ghostEl) {
        ev.preventDefault();
        ghostEl.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
        const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest("[data-drop]") ?? null;
        if (target !== hover) { hover?.classList.remove("drop-hover"); target?.classList.add("drop-hover"); hover = target; }
      }
    };
    const up = (ev: PointerEvent) => {
      end();
      ignoreClick.current = true;
      setTimeout(() => (ignoreClick.current = false), 0);
      if (!ghostEl) { onTap(); return; }
      const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-drop]");
      if (target?.dataset.drop) onDrop(target.dataset.drop);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      hover?.classList.remove("drop-hover");
      ghostEl?.remove();
      cleanup.current = null;
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    cleanup.current = end;
  };

  return (
    <button type="button" className={`${className} ${selected ? "is-selected" : ""}`} aria-label={ariaLabel} aria-pressed={selected}
      disabled={disabled} onPointerDown={down} style={{ touchAction: "none" }}
      onClick={() => { if (!ignoreClick.current) onTap(); }}>
      {label}
    </button>
  );
}
