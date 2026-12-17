"use client";

import { useRef, useState } from "react";
import type { ExplorerBlock, SentenceForm } from "@codeeaq/shared-types";
import { badgeText, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Part } from "./Card";
import { chipWidth, explorerLayout } from "./layout";
import { useToldLater } from "./useValues";
import { sentenceChange } from "./words";

// A sentence with each word coloured by its job, in up to four forms. When
// the form changes, words that stay glide to their new places, words that come
// in fade in, and words that go fade out: the student sees what moves.

type SentenceBlock = Extract<ExplorerBlock, { kind: "sentence" }>;

const ROLE_INKS: [RegExp, string][] = [
  [/subject|कर्ता|doer/i, "var(--ink-blue)"],
  [/helping|auxiliary|सहायक/i, "var(--ink-orange)"],
  // Adverb before verb: "adverb" (and क्रिया विशेषण) would otherwise match the verb.
  [/adverb|क्रिया.?विशेषण/i, "var(--ink-amber)"],
  [/verb|क्रिया|action/i, "var(--ink-red)"],
  [/object|कर्म/i, "var(--ink-green)"],
  [/adjective|विशेषण/i, "var(--ink-violet)"],
  [/noun|संज्ञा/i, "var(--ink-indigo)"],
  [/pronoun|सर्वनाम/i, "var(--ink-indigo)"],
  [/preposition|conjunction|article|joining|connector/i, "var(--ink-gray)"],
];
const SPARE = ["var(--ink-indigo)", "var(--ink-violet)", "var(--ink-amber)", "var(--ink-green)", "var(--ink-blue)"];

/** The ink for a word's job: the same job is always the same colour. */
export function roleInk(role: string | undefined): string {
  if (!role) return "var(--ink-gray)";
  const known = ROLE_INKS.find(([re]) => re.test(role));
  if (known) return known[1];
  let h = 0;
  for (const c of role) h = (h * 31 + c.charCodeAt(0)) | 0;
  return SPARE[Math.abs(h) % SPARE.length];
}

const CHIP_H = 48;
const ROW_H = 92;
const GAP = 12;

/** Each word of a form, under a key that stays the same from form to form ("was", "was#2"), and where it goes. */
function placeWords(form: SentenceForm, width: number) {
  const seen = new Map<string, number>();
  const out: { key: string; text: string; role?: string; x: number; y: number; w: number }[] = [];
  let x = 0;
  let row = 0;
  for (const word of form.words) {
    const base = word.text.toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const w = chipWidth(word.text);
    if (x > 0 && x + w > width) {
      row++;
      x = 0;
    }
    out.push({ key: n > 1 ? `${base}#${n}` : base, text: word.text, role: word.role, x, y: row * ROW_H, w });
    x += w + GAP;
  }
  return out;
}

export function SentenceExplorer({ block, width }: { block: SentenceBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry } = useSimHost();
  const n = block.forms.length;
  const sent = Math.min(n, Math.max(1, block.form ?? 1)) - 1;
  const [form, setForm] = useState(sent);
  const [from, setFrom] = useState(sent);
  const [following, setFollowing] = useState(sent);
  if (following !== sent) {
    setFollowing(sent);
    setFrom(form);
    setForm(sent);
  }
  const tell = useToldLater(onReport);
  const pick = (i: number) => {
    if (i === form) return;
    setFrom(form);
    setForm(i);
    tell(`(On the board, the student switched the sentence explorer to its "${block.forms[i].label || `form ${i + 1}`}" form. If you asked them to, say whether it is the right one; otherwise carry on.)`);
  };
  const tabs = useRef<HTMLDivElement>(null);
  useOwnPresses(tabs);

  const width0 = L.inner - 24;
  const placed = block.forms.map((f) => placeWords(f, width0));
  const now = placed[form];
  // Every word of every form, each drawn once: where it is in this form, or faded where it last was.
  const all = new Map<string, (typeof now)[number] & { here: boolean }>();
  for (let i = placed.length - 1; i >= 0; i--) for (const p of placed[i]) all.set(p.key, { ...p, here: false });
  for (const p of placed[from] ?? []) all.set(p.key, { ...p, here: false });
  for (const p of now) all.set(p.key, { ...p, here: true });
  const roles = [...new Set(block.forms.flatMap((f) => f.words.map((w) => w.role).filter((r): r is string => !!r)))];
  const change = sentenceChange(block, from, form);

  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry)} watch={!canTry} title={block.title ?? "How the sentence is built"} tool={block.forms[form].label || undefined} caption={block.caption}>
      <Part L={L} name="picture" className="sim-scene explore-sentence">
        <div className="explore-words" style={{ left: 12, top: 14, width: width0 }}>
          {[...all.values()].map((p) => (
            <div
              key={p.key}
              className={p.here ? "explore-word" : "explore-word is-gone"}
              style={{ width: p.w, transform: `translate(${p.x}px, ${p.y}px)`, ["--ink" as string]: roleInk(p.role) }}
              aria-hidden={!p.here}
            >
              <span className="explore-word-text" style={{ height: CHIP_H }}>
                {p.text}
              </span>
              {p.role && <span className="explore-word-role">{p.role}</span>}
            </div>
          ))}
        </div>
      </Part>
      {n > 1 && (
        <div ref={tabs}>
          <Part L={L} name="controls" className="sim-options explore-forms" style={{ flexWrap: "wrap" }}>
            {block.forms.map((f, i) => (
              <button key={i} type="button" role="radio" aria-checked={i === form} className={i === form ? "is-on" : ""} disabled={!canTry && i !== form} onClick={() => pick(i)}>
                {f.label || `Form ${i + 1}`}
              </button>
            ))}
          </Part>
        </div>
      )}
      {n > 1 && (
        <Part L={L} name="result" className="sim-insight" live>
          <div className="sim-insight-label">What changed</div>
          <p>{change || "Switch the form and watch which words move, come in or go out."}</p>
        </Part>
      )}
      {roles.length > 0 && (
        <Part L={L} name="legend" className="explore-legend">
          {roles.map((r) => (
            <span key={r} style={{ ["--ink" as string]: roleInk(r) }}>
              {r}
            </span>
          ))}
        </Part>
      )}
    </Card>
  );
}
