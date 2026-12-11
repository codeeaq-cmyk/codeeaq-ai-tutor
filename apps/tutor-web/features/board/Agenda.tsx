import { Fragment } from "react";

/** Where one step of the lesson's path stands: "started" has been taught but not yet shown. */
export type StepState = "done" | "now" | "started" | "todo" | "again";

export interface PathStep {
  text: string;
  state: StepState;
  /** A few words after it, such as "to revise". */
  note?: string;
}

/**
 * The lesson's path, written in the corner of the board: what it will cover,
 * with what is done ticked off and what is being taught now marked.
 */
export function Agenda({ title = "Today’s path", steps, footer }: { title?: string; steps: PathStep[]; footer?: string }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-line/70 bg-surface/70 p-4 shadow-card backdrop-blur-sm">
      <h2 className="text-xl font-bold">{title}</h2>
      <ol className="mt-2 space-y-1.5 text-base leading-snug sm:text-lg">
        {steps.map((step, i) => (
          <li key={i} className={`flex gap-2 ${step.state === "todo" ? "text-muted" : ""}`} aria-current={step.state === "now" ? "step" : undefined}>
            <span className="w-5 shrink-0 text-right tabular-nums">{i + 1}.</span>
            <span className="min-w-0">
              {step.state === "now" ? (
                <mark className="marker marker-still font-bold">{step.text}</mark>
              ) : (
                <Fragment>{step.text}</Fragment>
              )}
              {step.state === "done" && (
                <span className="ml-1 font-bold text-(--ink-green)" aria-label="done">
                  ✓
                </span>
              )}
              {step.note && <span className="ml-1.5 text-sm text-(--ink-amber)">{step.note}</span>}
            </span>
          </li>
        ))}
      </ol>
      {footer && <p className="mt-3 border-t border-line/70 pt-2 text-sm text-muted">{footer}</p>}
    </section>
  );
}
