"use client";

import Link from "next/link";
import { useState } from "react";
import { examBlueprint, sectionLetter, type Question } from "@codeeaq/shared-types";
import { MathText } from "@/features/board/MathText";
import { KIND_CHIP, MarksBadge, RichText, Scheme } from "@/features/questions/parts";
import { Icon, PrimaryButton, ProgressRing } from "@/features/ui";
import { markOwnAnswer, markTyped } from "@/lib/exam";
import {
  clock,
  marksText,
  paperQuestions,
  paperToMark,
  scoreAttempt,
  selfMarks,
  share,
  verdict,
  type ExamAttempt,
  type PaperQuestion,
  type QuestionMark,
} from "@/lib/examScore";
import type { ChapterTarget } from "@/lib/target";

const LETTERS = ["A", "B", "C", "D"];
type Show = "all" | "lost" | "to-mark";

export function examDate(at: number): string {
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/**
 * A handed-in paper: the score, where marks were lost, and every answer beside
 * the model answer and marking scheme. Answers written on paper are marked
 * here by the student, point by point.
 */
export function ExamResults({
  attempt,
  target,
  lessonFor,
  onBack,
  onPractice,
}: {
  attempt: ExamAttempt;
  target: ChapterTarget;
  /** The lesson that teaches a topic, if there is one. */
  lessonFor: (topic: string) => string | undefined;
  onBack: () => void;
  onPractice: () => void;
}) {
  const [show, setShow] = useState<Show>("all");
  const score = scoreAttempt(attempt);
  const blueprint = examBlueprint(attempt.size);
  const questions = paperQuestions(attempt);
  const toMark = paperToMark(attempt);
  const waiting = attempt.marking === "pending";
  const complete = score.pending === 0;
  const fraction = score.marked ? score.awarded / score.marked : 0;
  const { title, note } = verdict(complete ? score.awarded / score.total : fraction);
  const weak = score.byTopic.filter((t) => t.marked > 0 && share(t) < 0.6);

  const lost = (p: PaperQuestion) => {
    const m = attempt.marks[p.q.id];
    return !!m && m.awarded < p.q.marks;
  };
  const shown = questions.filter((p) => (show === "lost" ? lost(p) : show === "to-mark" ? !attempt.marks[p.q.id] : true));

  const tick = (q: Question, index: number) => {
    const mark = attempt.marks[q.id];
    const met = mark?.met ?? [];
    const next = met.includes(index) ? met.filter((i) => i !== index) : [...met, index].sort((a, b) => a - b);
    markOwnAnswer(target.key, attempt.id, q.id, { awarded: selfMarks(q, next), met: next, by: "self", ...(mark?.feedback ? { feedback: mark.feedback } : {}) });
  };
  const none = (q: Question) => markOwnAnswer(target.key, attempt.id, q.id, { awarded: 0, met: [], by: "self" });

  const startMarking = () => {
    setShow("to-mark");
    requestAnimationFrame(() => document.getElementById("answers")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div>
      <button type="button" onClick={onBack} className="-ml-1 mb-4 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-sm font-medium text-muted hover:text-fg">
        <Icon name="back" className="h-4 w-4" /> All exams
      </button>

      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
        <div className="text-sm text-muted">
          {blueprint.name} · {examDate(attempt.submittedAt ?? attempt.createdAt)} · {clock(attempt.elapsedMs)} of {attempt.minutes} min
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-5 sm:gap-7">
          <div className="relative grid shrink-0 place-items-center">
            <ProgressRing value={complete ? score.awarded / score.total : fraction} size={112} />
            <div className="absolute text-center">
              <div className="text-2xl font-semibold tabular-nums leading-none">{marksText(score.awarded)}</div>
              <div className="mt-1 text-xs text-muted tabular-nums">of {complete ? score.total : marksText(score.marked)}</div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{complete ? title : "Marked so far"}</h2>
            <p className="mt-1 text-muted">
              {complete ? (
                <>
                  <span className="font-semibold text-fg tabular-nums">{Math.round((score.awarded / score.total) * 100)}%</span> · {note}
                </>
              ) : (
                `${score.pending} ${score.pending === 1 ? "answer is" : "answers are"} still to be marked. Your score so far is out of the marks given.`
              )}
            </p>
          </div>
        </div>

        {waiting && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-[15px]">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            <span>The examiner is marking your typed answers against the marking scheme…</span>
          </div>
        )}
        {attempt.marking === "failed" && (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-line px-4 py-3 text-[15px]">
            <span className="flex-1">Your typed answers couldn’t be marked just now. Try again, or mark them yourself below.</span>
            <button type="button" onClick={() => markTyped(target.key, target.ref, attempt.id)} className="inline-flex items-center gap-1.5 font-semibold text-accent">
              <Icon name="refresh" className="h-4 w-4" /> Try again
            </button>
          </div>
        )}
        {toMark.length > 0 && (
          <button
            type="button"
            onClick={startMarking}
            className="mt-5 flex w-full items-center gap-4 rounded-2xl border border-(--ink-amber) bg-[color-mix(in_oklab,var(--ink-amber)_8%,transparent)] px-4 py-3 text-left"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-(--ink-amber) text-white">
              <Icon name="paper" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                {toMark.length === 1 ? "1 answer on paper to mark" : `${toMark.length} answers on paper to mark`}
              </span>
              <span className="block text-sm text-muted">Tick the points of the marking scheme your answer made.</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-accent">Mark now</span>
          </button>
        )}

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">By section</h3>
            <ul className="space-y-2">
              {score.bySection.map((s, i) => (
                <Bar key={i} label={`${sectionLetter(i)} · ${KIND_CHIP[s.kind]}`} awarded={s.awarded} marked={s.marked} total={s.total} />
              ))}
            </ul>
          </div>
          {score.byTopic.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-muted">By topic</h3>
              <ul className="space-y-2">
                {score.byTopic.map((t) => (
                  <Bar key={t.topic} label={t.topic} awarded={t.awarded} marked={t.marked} total={t.total} />
                ))}
              </ul>
            </div>
          )}
        </div>

        {weak.length > 0 && complete && (
          <div className="mt-6 rounded-2xl bg-surface-2/70 p-4">
            <h3 className="font-semibold">Worth revising</h3>
            <ul className="mt-2 space-y-1.5">
              {weak.map((t) => {
                const href = lessonFor(t.topic);
                return (
                  <li key={t.topic} className="flex items-center gap-3 text-[15px]">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-(--ink-amber)" />
                    <span className="min-w-0 flex-1">{t.topic}</span>
                    {href && (
                      <Link href={href} className="shrink-0 text-sm font-semibold text-accent">
                        Learn it again
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <PrimaryButton onClick={onBack}>
            <Icon name="exam" className="h-5 w-5" /> Take another exam
          </PrimaryButton>
          <button type="button" onClick={onPractice} className="rounded-xl border border-line px-4 py-3 font-medium hover:border-accent/40">
            Practice questions
          </button>
        </div>
      </section>

      <div id="answers" className="scroll-mt-4 pt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold tracking-tight">Your answers</h3>
          <div className="flex gap-1.5" role="tablist" aria-label="Which answers to show">
            {(
              [
                ["all", "All", questions.length],
                ["lost", "Lost marks", questions.filter(lost).length],
                ["to-mark", "To mark", score.pending],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={show === id}
                onClick={() => setShow(id)}
                className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                  show === id ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface hover:border-accent/40"
                }`}
              >
                {label} <span className="tabular-nums opacity-70">{count}</span>
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">
            {show === "lost" ? "You didn’t lose a mark on what’s been marked." : "Everything is marked."}
          </p>
        ) : (
          <ol className="space-y-3">
            {shown.map((p) => (
              <AnswerCard
                key={p.q.id}
                paper={p}
                attempt={attempt}
                waiting={waiting}
                onTick={(i) => tick(p.q, i)}
                onNone={() => none(p.q)}
              />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Bar({ label, awarded, marked, total }: { label: string; awarded: number; marked: number; total: number }) {
  const value = marked ? awarded / marked : 0;
  const color = !marked ? "bg-line" : value >= 0.75 ? "bg-(--ink-green)" : value >= 0.5 ? "bg-accent" : "bg-(--ink-amber)";
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 tabular-nums text-muted">
          {marked > 0 && `${marksText(awarded)} / ${marksText(marked)}`}
          {marked < total && (
            <span className="text-(--ink-amber)">
              {marked > 0 && " · "}
              {marksText(total - marked)} to mark
            </span>
          )}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full rounded-full ${color} transition-[width] duration-700`} style={{ width: `${value * 100}%` }} />
      </div>
    </li>
  );
}

function AnswerCard({
  paper,
  attempt,
  waiting,
  onTick,
  onNone,
}: {
  paper: PaperQuestion;
  attempt: ExamAttempt;
  waiting: boolean;
  onTick: (index: number) => void;
  onNone: () => void;
}) {
  const { q, number, section } = paper;
  const mark: QuestionMark | undefined = attempt.marks[q.id];
  const response = attempt.responses[q.id];
  const mcq = q.kind === "mcq";
  const typed = !!response?.text?.trim() && !response.onPaper;
  const ownToMark = !mcq && !mark && !!response?.onPaper;

  return (
    <li id={`answer-${q.id}`} className={`rounded-2xl border bg-surface p-4 sm:p-5 ${ownToMark ? "border-(--ink-amber)" : "border-line"}`}>
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold tabular-nums text-muted">
          Q{number} · Section {sectionLetter(section)}
        </span>
        {q.topic && <span className="min-w-0 truncate text-muted">{q.topic}</span>}
        {attempt.flagged.includes(q.id) && (
          <span className="text-(--ink-amber)" title="You flagged this question">
            <Icon name="flag" className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="ml-auto shrink-0">
          <MarksBadge awarded={mark?.awarded} marks={q.marks} pending={waiting && typed && !mark} />
        </span>
      </div>

      <RichText text={q.question} className="mt-3 text-[17px] leading-relaxed" />

      {mcq && q.options ? (
        <div className="mt-4 space-y-2">
          {q.options.map((option, i) => {
            const right = i === q.correct;
            const mine = i === response?.choice;
            return (
              <div
                key={i}
                className={`flex items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 ${
                  right
                    ? "border-(--ink-green) bg-[color-mix(in_oklab,var(--ink-green)_10%,transparent)]"
                    : mine
                      ? "border-(--ink-red) bg-[color-mix(in_oklab,var(--ink-red)_8%,transparent)]"
                      : "border-transparent opacity-70"
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-semibold ${
                    right ? "bg-(--ink-green) text-white" : mine ? "bg-(--ink-red) text-white" : "bg-surface-2 text-muted"
                  }`}
                >
                  {right ? <Icon name="check" className="h-3.5 w-3.5" /> : LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1">
                  <MathText text={option} />
                </span>
                {mine && <span className="shrink-0 text-xs font-semibold text-muted">Your answer</span>}
              </div>
            );
          })}
          {response?.choice === undefined && <p className="text-sm font-medium text-(--ink-amber)">Not answered</p>}
          {q.answer && <RichText text={q.answer} className="pt-1 text-[15px] leading-relaxed text-muted" />}
        </div>
      ) : (
        <>
          <Label>Your answer</Label>
          {typed ? (
            <p className="whitespace-pre-wrap rounded-xl bg-surface-2/60 px-4 py-3 leading-relaxed">{response!.text}</p>
          ) : response?.onPaper ? (
            <p className="flex items-center gap-2 text-muted">
              <Icon name="paper" className="h-4 w-4" /> Written on paper
            </p>
          ) : (
            <p className="font-medium text-(--ink-amber)">Not answered</p>
          )}

          {mark?.feedback && mark.by !== "auto" && (
            <div className="mt-3 flex gap-3 rounded-xl border border-line px-4 py-3">
              <Icon name="sparkle" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <p className="text-[15px] leading-relaxed">
                <span className="font-semibold">Examiner: </span>
                {mark.feedback}
              </p>
            </div>
          )}

          <Label tone="green">Model answer</Label>
          <RichText text={q.answer} className="leading-relaxed" />

          <Label>Marking scheme</Label>
          {response?.onPaper || typed ? (
            <>
              {ownToMark && <p className="mb-1.5 text-sm font-medium text-(--ink-amber)">Tick each point your answer made.</p>}
              <Scheme points={q.scheme} met={mark?.met ?? []} onToggle={onTick} />
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
                {ownToMark ? (
                  <button type="button" onClick={onNone} className="font-medium hover:text-fg">
                    My answer made none of these
                  </button>
                ) : mark?.by === "examiner" ? (
                  <span>Marked by the examiner. Think it’s wrong? Tick the points you made.</span>
                ) : mark?.by === "self" ? (
                  <span>
                    You gave this <span className="font-semibold text-fg">{marksText(mark.awarded)}</span> of {q.marks}.
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <Scheme points={q.scheme} />
          )}
        </>
      )}
    </li>
  );
}

function Label({ children, tone }: { children: React.ReactNode; tone?: "green" }) {
  return (
    <div className={`mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider ${tone === "green" ? "text-(--ink-green)" : "text-muted"}`}>{children}</div>
  );
}

