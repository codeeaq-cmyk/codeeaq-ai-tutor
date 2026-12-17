"use client";

import { useEffect, useRef, useState } from "react";
import { SPEEDS, speedLabel, type Speed } from "@/lib/voiceSpeed";

/** A button showing how fast the tutor speaks, which opens the choice of speeds above it. */
export function SpeedControl({ speed, onChange }: { speed: Speed; onChange: (speed: Speed) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Voice speed: ${speedLabel(speed)}`}
        title="Voice speed"
        className={`grid h-11 min-w-11 place-items-center rounded-full px-2 text-sm font-bold tabular-nums transition-colors ${open ? "bg-accent-soft text-accent" : speed === 1 ? "text-muted hover:bg-surface-2 hover:text-fg" : "bg-accent-soft text-accent hover:bg-accent-soft/80"}`}
      >
        {speedLabel(speed)}
      </button>
      {open && (
        <div className="rise-in absolute right-0 bottom-full z-40 mb-2 w-52 rounded-2xl border border-line bg-surface p-3 shadow-lift">
          <p className="px-1 pb-2 text-xs font-semibold text-muted">Voice speed</p>
          <div role="radiogroup" aria-label="Voice speed" className="grid grid-cols-4 gap-1 rounded-full bg-surface-2 p-1">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={speed === s}
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className={`min-h-9 rounded-full text-sm font-semibold tabular-nums transition ${speed === s ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg"}`}
              >
                {speedLabel(s)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
