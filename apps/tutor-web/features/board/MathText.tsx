import { memo, type CSSProperties, type ReactNode } from "react";
import katex from "katex";
import "katex/contrib/mhchem";
import { startAt } from "./reveal";
import { endOf, pieces, type Piece } from "./writing";

// KaTeX with `trust: false` refuses links, raw HTML and styling commands, and
// escapes all text, so model-written LaTeX can't inject markup.
function renderLatex(latex: string, displayMode: boolean): string {
  return katex.renderToString(latex, { displayMode, throwOnError: false, trust: false, strict: "ignore", macros: { ...MACROS } });
}

// Commands models write that KaTeX doesn't know. A fresh copy each time, as KaTeX may add to it.
const MACROS = { "\\Ohm": "\\Omega", "\\ohm": "\\Omega" };

/** A standalone formula. With `at`, it comes up at that moment (see reveal.ts). */
export const MathBlock = memo(function MathBlock({ latex, at }: { latex: string; at?: number }) {
  return (
    <div
      className={`overflow-x-auto py-1 text-lg ${at === undefined ? "" : "ink-rise"}`}
      style={at === undefined ? undefined : startAt(at)}
      // Safe: KaTeX output with trust disabled (see above).
      dangerouslySetInnerHTML={{ __html: renderLatex(latex, true) }}
    />
  );
});

/**
 * Text with inline maths between $...$ and key words marked between ==...==.
 * With `at`, it is written out word by word from that moment, like a pen, and
 * each mark is swiped on once its words are written; without, it is simply there.
 */
export const MathText = memo(function MathText({ text, at }: { text: string; at?: number }) {
  const written = pieces(text);
  const draw = (piece: Piece, key: number) => {
    if (piece.kind === "space") return piece.text;
    const className = at === undefined ? undefined : "ink-word";
    const style = at === undefined ? undefined : ({ ...startAt(at + piece.start), "--dur": `${piece.dur}ms` } as CSSProperties);
    return piece.kind === "math" ? (
      // Safe: KaTeX output with trust disabled (see above).
      <span key={key} className={className} style={style} dangerouslySetInnerHTML={{ __html: renderLatex(piece.text, false) }} />
    ) : (
      <span key={key} className={className} style={style}>
        {piece.text}
      </span>
    );
  };

  // Runs of pieces under one mark are held together, so the highlighter goes over the spaces too.
  const out: ReactNode[] = [];
  for (let i = 0; i < written.length; ) {
    const mark = written[i].mark;
    if (mark === undefined) {
      out.push(draw(written[i], i));
      i++;
      continue;
    }
    const run: Piece[] = [];
    const first = i;
    while (i < written.length && written[i].mark === mark) run.push(written[i++]);
    out.push(
      <mark
        key={`m${first}`}
        className={at === undefined ? "marker marker-still" : "marker"}
        style={at === undefined ? undefined : startAt(at + endOf(run))}
      >
        {run.map((piece, j) => draw(piece, first + j))}
      </mark>,
    );
  }
  return <>{out}</>;
});
