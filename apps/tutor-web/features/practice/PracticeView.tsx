"use client";

import { useEffect, useMemo, useState } from "react";
import { QUESTION_KINDS, type Question, type QuestionKind } from "@codeeaq/shared-types";
import { MathText } from "@/features/board/MathText";
import { KIND_CHIP, KIND_PLURAL, kindTitle, lengthHint, RichText, Scheme, Tag } from "@/features/questions/parts";
import { Icon } from "@/features/ui";
import { marksText } from "@/lib/examScore";
import { markPractice, usePractice, type SelfMark, type SetStatus } from "@/lib/practice";
import type { ChapterTarget } from "@/lib/target";

type Filter = QuestionKind | "all" | "revise";

interface Numbered {
  q: Question;
  number: number;
}

const LETTERS = ["A", "B", "C", "D"];

/**
 * The chapter's question bank: every kind of question from one-mark multiple
 * choice to essays, each with its model answer and marking scheme, to try and
 * check one at a time, or to read through with every answer shown.
 */
export function PracticeView({ target, topics, ready }: { target: ChapterTarget; topics: string[]; ready: boolean }) {
  const { bank, status, more, retry } = usePractice(target.key, target.ref, topics, ready);
  const [filter, setFilter] = useState<Filter>("all");
  const [showAll, setShowAll] = useState(false);
  const [printing, setPrinting] = useState(false);

  const numbered = useMemo(() => {
    let n = 0;
    const byKind = {} as Record<QuestionKind, Numbered[]>;
    for (const { kind } of QUESTION_KINDS) byKind[kind] = (bank.sets[kind] ?? []).map((q) => ({ q, number: ++n }));
    return byKind;
  }, [bank.sets]);
  const all = QUESTION_KINDS.flatMap(({ kind }) => numbered[kind]);
  const tried = all.filter(({ q }) => bank.marks[q.id]).length;
  const toRevise = all.filter(({ q }) => bank.marks[q.id] === "revise");
  const writing = QUESTION_KINDS.filter(({ kind }) => status(kind) === "loading").length;

  // Printing shows every answer, then puts the page back as it was.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  const kinds = filter === "all" ? QUESTION_KINDS.map((k) => k.kind) : filter === "revise" ? [] : [filter];
  const reveal = showAll || printing;
  const card = ({ q, number }: Numbered) => (
    <PracticeCard
      key={q.id}
      q={q}
      number={number}
      mark={bank.marks[q.id]}
      pick={bank.picks[q.id]}
      reveal={reveal}
      printing={printing}
      onMark={(mark, pick) => markPractice(target.key, q.id, mark, pick)}
    />
  );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight">Practice questions</h2>
          <p className="mt-0.5 text-[15px] text-muted">From 1 mark to essays, each with a model answer and the examiner’s marking scheme.</p>
        </div>
        <div className="flex shrink-0 gap-2 print:hidden">
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => setShowAll((s) => !s)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold shadow-card transition duration-200 active:scale-[0.98] ${
              showAll ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface hover:border-accent/40 hover:bg-accent-soft"
            }`}
          >
            <Icon name="eye" className="h-4 w-4" />
            {showAll ? "Hide answers" : "Show all answers"}
          </button>
          <button
            type="button"
            onClick={() => setPrinting(true)}
            disabled={!all.length}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-semibold shadow-card transition duration-200 hover:border-accent/40 hover:bg-accent-soft active:scale-[0.98] disabled:opacity-40"
            title="Print every question with its answer, or save it as a PDF"
          >
            <Icon name="print" className="h-4 w-4" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>

      {all.length > 0 && (
        <div className="mt-4 print:hidden">
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(tried / all.length) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-sm text-muted">
            <span className="font-medium text-fg tabular-nums">{tried}</span> of {all.length} tried
            {toRevise.length > 0 && <span className="text-(--ink-amber)"> · {toRevise.length} to revise</span>}
            {writing > 0 && <span> · writing {writing === 1 ? "1 more section" : `${writing} more sections`}…</span>}
          </p>
        </div>
      )}

      <div className="sticky top-0 z-20 -mx-5 mt-4 bg-bg/95 px-5 py-3 backdrop-blur print:hidden">
        <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label="Kinds of question">
          <FilterChip selected={filter === "all"} onClick={() => setFilter("all")} label="All" count={all.length} />
          {QUESTION_KINDS.map(({ kind }) => (
            <FilterChip
              key={kind}
              selected={filter === kind}
              onClick={() => setFilter(kind)}
              label={KIND_CHIP[kind]}
              count={numbered[kind].length}
              busy={status(kind) === "loading"}
            />
          ))}
          {(toRevise.length > 0 || filter === "revise") && (
            <FilterChip selected={filter === "revise"} onClick={() => setFilter("revise")} label="To revise" count={toRevise.length} tone="amber" />
          )}
        </div>
      </div>

      {filter === "revise" ? (
        toRevise.length ? (
          <ol className="space-y-3">{toRevise.map(card)}</ol>
        ) : (
          <Empty>
            Nothing to revise. Questions you get wrong, or mark <span className="font-medium text-fg">Revise later</span>, gather here.
          </Empty>
        )
      ) : (
        kinds.map((kind) => (
          <KindSection
            key={kind}
            kind={kind}
            questions={numbered[kind]}
            status={status(kind)}
            onMore={() => more(kind)}
            onRetry={() => retry(kind)}
            card={card}
            printing={printing}
          />
        ))
      )}
    </div>
  );
}

function FilterChip({
  selected,
  onClick,
  label,
  count,
  busy,
  tone,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  count: number;
  busy?: boolean;
  tone?: "amber";
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold transition duration-200 ${
        selected
          ? tone === "amber"
            ? "border-(--ink-amber) bg-(--ink-amber) text-white shadow-card"
            : "border-accent bg-accent text-accent-fg shadow-accent"
          : "border-line bg-surface shadow-card hover:border-accent/40 hover:bg-accent-soft"
      }`}
    >
      {label}
      {busy ? (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" aria-label="writing" />
      ) : (
        <span className={`text-xs tabular-nums ${selected ? "opacity-80" : "text-muted"}`}>{count}</span>
      )}
    </button>
  );
}

function KindSection({
  kind,
  questions,
  status,
  onMore,
  onRetry,
  card,
  printing,
}: {
  kind: QuestionKind;
  questions: Numbered[];
  status: SetStatus;
  onMore: () => void;
  onRetry: () => void;
  card: (n: Numbered) => React.ReactNode;
  printing: boolean;
}) {
  const { name, marks } = kindTitle(kind);
  return (
    <section className="mb-10 break-inside-avoid-page">
      <header className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold">
          {name} <span className="font-normal text-muted">· {marks}</span>
        </h3>
        {questions.length > 0 && <span className="text-sm text-muted tabular-nums">{questions.length} questions</span>}
      </header>

      {status === "loading" ? (
        <div aria-busy className="space-y-3">
          <p className="text-sm text-muted">Writing {KIND_PLURAL[kind]} with answers…</p>
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      ) : status === "failed" ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card px-5 py-4">
          <p>These questions couldn’t be written just now.</p>
          <button type="button" onClick={onRetry} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
            <Icon name="refresh" className="h-4 w-4" /> Try again
          </button>
        </div>
      ) : (
        <>
          <ol className="space-y-3">{questions.map(card)}</ol>
          {!printing && (
            <div className="mt-3">
              <button
                type="button"
                onClick={onMore}
                disabled={status === "more"}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-4 py-3 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-wait"
              >
                {status === "more" ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> Writing more…
                  </>
                ) : (
                  <>
                    <Icon name="plus" className="h-4 w-4" /> More {KIND_PLURAL[kind]}
                  </>
                )}
              </button>
              {status === "more-failed" && <p className="mt-2 text-center text-sm text-muted">Couldn’t write more just now. Try again in a moment.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function PracticeCard({
  q,
  number,
  mark,
  pick,
  reveal,
  printing,
  onMark,
}: {
  q: Question;
  number: number;
  mark: SelfMark | undefined;
  pick: number | undefined;
  reveal: boolean;
  printing: boolean;
  onMark: (mark: SelfMark | undefined, pick?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const mcq = q.kind === "mcq";
  const picked = mcq && pick !== undefined;
  const shown = open || reveal || picked;
  const hint = lengthHint(q.kind);

  return (
    <li className="break-inside-avoid rounded-2xl border border-line bg-surface shadow-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold tabular-nums text-muted">Q{number}</span>
        <Tag tone="accent">
          {marksText(q.marks)} {q.marks === 1 ? "mark" : "marks"}
        </Tag>
        {q.topic && <span className="min-w-0 truncate text-muted">{q.topic}</span>}
        <span className="ml-auto shrink-0 print:hidden">
          {mark === "got" && (
            <Tag tone="green">
              <Icon name="check" className="h-3 w-3" /> Got it
            </Tag>
          )}
          {mark === "revise" && <Tag tone="amber">To revise</Tag>}
        </span>
      </div>

      <RichText text={q.question} className="mt-3 text-[17px] leading-relaxed" />

      {mcq && q.options && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={`Options for question ${number}`}>
          {q.options.map((option, i) => {
            const right = i === q.correct;
            const mine = i === pick;
            const style = !shown
              ? "border-line hover:border-accent hover:bg-accent-soft"
              : right
                ? "border-(--ink-green) bg-[color-mix(in_oklab,var(--ink-green)_12%,transparent)]"
                : mine
                  ? "border-(--ink-red) bg-[color-mix(in_oklab,var(--ink-red)_10%,transparent)]"
                  : "border-line opacity-60";
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={mine}
                disabled={picked}
                onClick={() => onMark(right ? "got" : "revise", i)}
                className={`flex items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors ${style}`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-semibold ${
                    shown && right ? "bg-(--ink-green) text-white" : shown && mine ? "bg-(--ink-red) text-white" : "bg-surface-2 text-muted"
                  }`}
                >
                  {shown && right ? <Icon name="check" className="h-3.5 w-3.5" /> : LETTERS[i]}
                </span>
                <span className="min-w-0">
                  <MathText text={option} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!mcq && !shown && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          {hint && <span className="text-sm text-muted">{hint}</span>}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-2 text-sm font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-fg"
          >
            <Icon name="eye" className="h-4 w-4" /> Show answer
          </button>
        </div>
      )}

      {shown && (
        <div className="rise-in mt-4 rounded-xl border border-line bg-bg/60 p-4">
          {picked && (
            <p className={`mb-1.5 font-semibold ${pick === q.correct ? "text-(--ink-green)" : "text-(--ink-red)"}`}>
              {pick === q.correct ? "Correct!" : `Not quite. The answer is ${LETTERS[q.correct ?? 0]}.`}
            </p>
          )}
          {mcq && !picked && <p className="mb-1.5 text-sm font-semibold text-(--ink-green)">Answer: {LETTERS[q.correct ?? 0]}</p>}
          {!mcq && <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-(--ink-green)">Model answer</div>}
          {q.answer && <RichText text={q.answer} className={`leading-relaxed ${mcq ? "text-muted" : ""}`} />}
          {!mcq && (
            <>
              <div className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Marking scheme</div>
              <Scheme points={q.scheme} />
            </>
          )}
        </div>
      )}

      {shown && !printing && (
        <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
          {mcq ? (
            picked && (
              <button type="button" onClick={() => onMark(undefined)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-muted hover:text-fg">
                <Icon name="refresh" className="h-3.5 w-3.5" /> Try again
              </button>
            )
          ) : (
            <>
              <span className="mr-1 text-sm text-muted">How did you do?</span>
              <SelfMarkButton active={mark === "got"} tone="green" onClick={() => onMark(mark === "got" ? undefined : "got")}>
                <Icon name="check" className="h-4 w-4" /> Got it
              </SelfMarkButton>
              <SelfMarkButton active={mark === "revise"} tone="amber" onClick={() => onMark(mark === "revise" ? undefined : "revise")}>
                <Icon name="refresh" className="h-4 w-4" /> Revise later
              </SelfMarkButton>
              {open && !reveal && (
                <button type="button" onClick={() => setOpen(false)} className="ml-auto rounded-lg px-2 py-1 text-sm font-medium text-muted hover:text-fg">
                  Hide answer
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

function SelfMarkButton({ active, tone, onClick, children }: { active: boolean; tone: "green" | "amber"; onClick: () => void; children: React.ReactNode }) {
  const on = tone === "green" ? "border-(--ink-green) bg-(--ink-green) text-white" : "border-(--ink-amber) bg-(--ink-amber) text-white";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${active ? on : "border-line hover:border-accent/40"}`}
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{children}</p>;
}
