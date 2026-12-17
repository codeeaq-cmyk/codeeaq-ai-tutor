"use client";

import { useEffect, useId, type RefObject } from "react";

// The controls every explorer shares: a slider, a row of options, and a way
// to keep presses on them from also moving the board underneath. While the
// tutor explains, they are shown but locked: the student watches them move.

export function Slider({
  label,
  min,
  max,
  step,
  value,
  valueText,
  disabled,
  onChange,
  onCommit,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  valueText: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  onCommit: () => void;
}) {
  const id = `sim-${label.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${useId().replace(/:/g, "")}`;
  return (
    <div className={disabled ? "sim-control is-locked" : "sim-control"}>
      <div className="sim-control-row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{valueText}</output>
      </div>
      <input
        id={id}
        className="sim-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        onBlur={onCommit}
        style={{ ["--fill" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </div>
  );
}

export function Options({
  label,
  options,
  value,
  disabled,
  onPick,
}: {
  label: string;
  options: readonly string[];
  value: number;
  disabled?: boolean;
  onPick: (index: number) => void;
}) {
  const id = useId();
  return (
    <div className={disabled ? "sim-control is-locked" : "sim-control"}>
      <div className="sim-control-row">
        <span id={id}>{label}</span>
      </div>
      <div className="sim-options" role="radiogroup" aria-labelledby={id}>
        {options.map((o, i) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={Math.round(value) === i}
            className={Math.round(value) === i ? "is-on" : ""}
            disabled={disabled}
            onClick={() => onPick(i)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Presses and keys on `ref` are its own: the board under it does not see them,
 * so moving a slider or pressing a button does not also move the board.
 */
export function useOwnPresses(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const keep = (e: Event) => e.stopPropagation();
    for (const type of ["pointerdown", "keydown"]) el.addEventListener(type, keep);
    return () => {
      for (const type of ["pointerdown", "keydown"]) el.removeEventListener(type, keep);
    };
  }, [ref]);
}

/** The badge on an explorer: the student's to try, or the tutor's to show. */
export function badgeText(canTry: boolean, activity = false): string {
  if (activity) return canTry ? "Your turn" : "In practice";
  return canTry ? "Try it" : "Watch";
}
