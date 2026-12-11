import { kindInfo, type MarkPoint, type QuestionKind } from "@codeeaq/shared-types";
import { MathText } from "@/features/board/MathText";
import { Icon } from "@/features/ui";
import { marksText } from "@/lib/examScore";

/** What a kind is called on a chip: short, and by its marks where that tells it apart. */
export const KIND_CHIP: Record<QuestionKind, string> = {
  mcq: "MCQ",
  one: "1 mark",
  two: "2 marks",
  three: "3 marks",
  case: "Case study",
  long: "5 marks",
  essay: "Essay",
};

/** "2-mark questions", for "More 2-mark questions". */
export const KIND_PLURAL: Record<QuestionKind, string> = {
  mcq: "MCQs",
  one: "1-mark questions",
  two: "2-mark questions",
  three: "3-mark questions",
  case: "case studies",
  long: "5-mark questions",
  essay: "essay questions",
};

const plural = (n: number, one: string) => `${marksText(n)} ${n === 1 ? one : `${one}s`}`;

/** "Short answer · 3 marks each" */
export function kindTitle(kind: QuestionKind): { name: string; marks: string } {
  const { name, marks } = kindInfo(kind);
  return { name, marks: `${plural(marks, "mark")} each` };
}

/** "Answer in about 30–50 words" */
export function lengthHint(kind: QuestionKind): string | undefined {
  const { words } = kindInfo(kind);
  if (kind === "one") return "Answer in a word or a sentence";
  if (kind === "case") return "Answer each part";
  return words ? `Answer in about ${words[0]}–${words[1]} words` : undefined;
}

/**
 * Text as questions and answers are written: lines kept, "- " lines as a list,
 * blank lines between paragraphs, maths between $…$.
 */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks: ({ list: false; lines: string[] } | { list: true; items: string[] })[] = [];
  for (const raw of text.replace(/\$\$/g, "$").split("\n")) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const item = /^[-•*]\s+(.*)$/.exec(line)?.[1];
    if (item !== undefined) {
      if (last?.list) last.items.push(item);
      else blocks.push({ list: true, items: [item] });
    } else if (last && !last.list) last.lines.push(line);
    else blocks.push({ list: false, lines: [line] });
  }
  return (
    <div className={`space-y-2.5 ${className}`}>
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted">
            {b.items.map((item, n) => (
              <li key={n}>
                <MathText text={item} />
              </li>
            ))}
          </ul>
        ) : b.lines.length ? (
          <p key={i}>
            {b.lines.map((l, n) => (
              <span key={n}>
                {n > 0 && <br />}
                <MathText text={l} />
              </span>
            ))}
          </p>
        ) : null,
      )}
    </div>
  );
}

/** A small rounded label. */
export function Tag({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "accent" | "green" | "amber" | "red" }) {
  const tones = {
    plain: "bg-surface-2 text-muted",
    accent: "bg-accent-soft text-accent",
    green: "bg-[color-mix(in_oklab,var(--ink-green)_14%,transparent)] text-(--ink-green)",
    amber: "bg-[color-mix(in_oklab,var(--ink-amber)_16%,transparent)] text-(--ink-amber)",
    red: "bg-[color-mix(in_oklab,var(--ink-red)_14%,transparent)] text-(--ink-red)",
  };
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** The marks an answer got, coloured by how well it did. */
export function MarksBadge({ awarded, marks, pending }: { awarded?: number; marks: number; pending?: boolean }) {
  if (awarded === undefined) return <Tag tone="plain">{pending ? "Marking…" : `– / ${marks}`}</Tag>;
  const tone = awarded >= marks ? "green" : awarded > 0 ? "amber" : "red";
  return (
    <Tag tone={tone}>
      {marksText(awarded)} / {marks}
    </Tag>
  );
}

/**
 * The marking scheme as a list of value points. With `onToggle` the student
 * ticks the points their answer made; `met` shows which were earned.
 */
export function Scheme({
  points,
  met,
  onToggle,
}: {
  points: MarkPoint[];
  met?: number[];
  onToggle?: (index: number) => void;
}) {
  return (
    <ul className="space-y-1.5">
      {points.map((p, i) => {
        const earned = met?.includes(i);
        const box = (
          <span
            className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-colors ${
              earned ? "border-(--ink-green) bg-(--ink-green) text-white" : met ? "border-line" : "border-transparent"
            }`}
            aria-hidden
          >
            {earned ? <Icon name="check" className="h-3.5 w-3.5" /> : !met && <span className="h-1.5 w-1.5 rounded-full bg-muted" />}
          </span>
        );
        const body = (
          <>
            {box}
            <span className={`min-w-0 flex-1 ${met && !earned ? "text-muted" : ""}`}>
              <MathText text={p.text} />
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">{plural(p.marks, "mark")}</span>
          </>
        );
        return (
          <li key={i}>
            {onToggle ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={!!earned}
                onClick={() => onToggle(i)}
                className="flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-left text-[15px] hover:bg-surface-2"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-start gap-3 px-2 py-1 text-[15px]">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
