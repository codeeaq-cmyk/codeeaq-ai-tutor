"use client";

import { useEffect, useState } from "react";
import { blueprintMarks, EXAM_BLUEPRINTS, examBlueprint, kindInfo, sectionLetter, type ExamSize } from "@codeeaq/shared-types";
import { KIND_PLURAL, kindTitle } from "@/features/questions/parts";
import { Icon, PrimaryButton, SECONDARY } from "@/features/ui";
import { cancelExam, markTyped, prepareExam, retryExam, saveCurrent, useExamBuild, useExams, type ExamBuild } from "@/lib/exam";
import { clock, isAnswered, marksText, paperMarks, paperQuestions, scoreAttempt, type ExamAttempt } from "@/lib/examScore";
import type { ChapterTarget } from "@/lib/target";
import { ExamResults, examDate } from "./ExamResults";
import { ExamRunner } from "./ExamRunner";

type View = { name: "home" } | { name: "paper" } | { name: "result"; id: string };

/**
 * Mock exams for the chapter. The student picks a paper; it is written while
 * they read the instructions; they sit it with the answers hidden; on handing
 * in, every answer is marked and shown beside the model answer.
 */
export function ExamView({
  target,
  topics,
  ready,
  lessonFor,
  onPractice,
}: {
  target: ChapterTarget;
  topics: string[];
  /** The chapter's parts are known, so questions can be spread over them. */
  ready: boolean;
  lessonFor: (topic: string) => string | undefined;
  onPractice: () => void;
}) {
  const exams = useExams(target.key);
  const build = useExamBuild(target.key);
  const [view, setView] = useState<View>({ name: "home" });
  const current = exams.current;

  // Typed answers still waiting for the examiner, after a reload too, are sent to be marked.
  useEffect(() => {
    for (const a of exams.history) if (a.marking === "pending") markTyped(target.key, target.ref, a.id);
    // `target.ref` is rebuilt each render; the key identifies the chapter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams.history, target.key]);

  const home = () => {
    setView({ name: "home" });
    window.scrollTo({ top: 0 });
  };

  if (view.name === "paper" && current?.startedAt) {
    return (
      <ExamRunner
        key={current.id}
        chapterKey={target.key}
        chapter={target.chapter}
        initial={current}
        onLeave={home}
        onHandedIn={(id) => {
          setView({ name: "result", id });
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (view.name === "result") {
    const attempt = exams.history.find((a) => a.id === view.id);
    if (attempt) return <ExamResults attempt={attempt} target={target} lessonFor={lessonFor} onBack={home} onPractice={onPractice} />;
  }

  if (build || (current && !current.startedAt)) {
    return (
      <ExamIntro
        build={build}
        ready={current && !current.startedAt ? current : undefined}
        onStart={(attempt) => {
          saveCurrent(target.key, { ...attempt, startedAt: Date.now() });
          setView({ name: "paper" });
        }}
        onRetry={() => retryExam(target.key, target.ref, topics)}
        onCancel={() => {
          cancelExam(target.key);
          if (current && !current.startedAt) saveCurrent(target.key, undefined);
        }}
      />
    );
  }

  return (
    <ExamHome
      exams={exams.history}
      current={current}
      ready={ready}
      onChoose={(size) => prepareExam(target.key, target.ref, size, topics)}
      onResume={() => setView({ name: "paper" })}
      onDiscard={() => saveCurrent(target.key, undefined)}
      onOpen={(id) => {
        setView({ name: "result", id });
        window.scrollTo({ top: 0 });
      }}
    />
  );
}

function ExamHome({
  exams,
  current,
  ready,
  onChoose,
  onResume,
  onDiscard,
  onOpen,
}: {
  exams: ExamAttempt[];
  current: ExamAttempt | undefined;
  ready: boolean;
  onChoose: (size: ExamSize) => void;
  onResume: () => void;
  onDiscard: () => void;
  onOpen: (id: string) => void;
}) {
  const [discarding, setDiscarding] = useState(false);
  const best = exams.reduce<number | undefined>((b, a) => {
    const s = scoreAttempt(a);
    if (s.pending) return b;
    const pct = s.awarded / s.total;
    return b === undefined || pct > b ? pct : b;
  }, undefined);

  return (
    <div>
      <h2 className="text-xl font-bold tracking-tight">Mock exam</h2>
      <p className="mt-0.5 text-[15px] text-muted">
        Sit a timed paper with the answers hidden. When you hand it in, every answer is marked like a board exam, with the model answer beside yours.
      </p>

      {current?.startedAt && (
        <InProgress attempt={current} discarding={discarding} onResume={onResume} onDiscard={() => setDiscarding(true)} onKeep={() => setDiscarding(false)} onConfirmDiscard={() => {
          setDiscarding(false);
          onDiscard();
        }} />
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {EXAM_BLUEPRINTS.map((b) => {
          const blocked = !!current?.startedAt || !ready;
          return (
            <button
              key={b.size}
              type="button"
              disabled={blocked}
              onClick={() => onChoose(b.size)}
              className={`group flex flex-col rounded-2xl border bg-surface p-5 text-left shadow-card transition duration-200 ${
                blocked ? "cursor-not-allowed border-line opacity-50" : "border-line hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lift"
              } ${b.size === "chapter" && !blocked ? "border-accent/40 ring-4 ring-accent/8" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{b.name}</span>
                {b.size === "chapter" && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-fg">Popular</span>}
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight tabular-nums">{blueprintMarks(b)}</span>
                <span className="text-sm text-muted">marks</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                <Icon name="clock" className="h-4 w-4" /> {b.minutes} minutes · {b.sections.reduce((n, s) => n + s.count, 0)} questions
              </div>
              <p className="mt-3 flex-1 text-sm leading-relaxed">{b.about}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-accent">
                {ready ? "Start" : "Getting the chapter ready…"} {ready && <Icon name="chevron" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </span>
            </button>
          );
        })}
      </div>
      {current?.startedAt && <p className="mt-2 text-sm text-muted">Finish or discard the exam in progress to start another.</p>}

      {exams.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="text-lg font-semibold">Past exams</h3>
            {best !== undefined && <span className="text-sm text-muted">Best: {Math.round(best * 100)}%</span>}
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {exams.map((a) => {
              const s = scoreAttempt(a);
              const pct = s.total ? s.awarded / s.total : 0;
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => onOpen(a.id)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-surface-2">
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-semibold tabular-nums ${
                        s.pending
                          ? "bg-surface-2 text-muted"
                          : pct >= 0.75
                            ? "bg-[color-mix(in_oklab,var(--ink-green)_15%,transparent)] text-(--ink-green)"
                            : pct >= 0.5
                              ? "bg-accent-soft text-accent"
                              : "bg-[color-mix(in_oklab,var(--ink-amber)_16%,transparent)] text-(--ink-amber)"
                      }`}
                    >
                      {s.pending ? "…" : `${Math.round(pct * 100)}%`}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{examBlueprint(a.size).name}</span>
                      <span className="block text-sm text-muted">{examDate(a.submittedAt ?? a.createdAt)}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <span className="block font-semibold tabular-nums">
                        {marksText(s.awarded)} / {s.total}
                      </span>
                      {s.pending > 0 && (
                        <span className="block text-xs text-(--ink-amber)">
                          {a.marking === "pending" ? "marking…" : `${s.pending} to mark`}
                        </span>
                      )}
                    </span>
                    <Icon name="chevron" className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function InProgress({
  attempt,
  discarding,
  onResume,
  onDiscard,
  onKeep,
  onConfirmDiscard,
}: {
  attempt: ExamAttempt;
  discarding: boolean;
  onResume: () => void;
  onDiscard: () => void;
  onKeep: () => void;
  onConfirmDiscard: () => void;
}) {
  const questions = paperQuestions(attempt);
  const answered = questions.filter((p) => isAnswered(p.q, attempt.responses[p.q.id])).length;
  const left = attempt.minutes * 60_000 - attempt.elapsedMs;
  return (
    <div className="mt-5 rounded-2xl border border-accent/50 bg-surface p-5 shadow-lift ring-4 ring-accent/8">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg shadow-accent">
          <Icon name="exam" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{examBlueprint(attempt.size).name} in progress</div>
          <div className="text-sm text-muted">
            {answered} of {questions.length} answered · {left > 0 ? `${clock(left)} left` : "time’s up"}
          </div>
        </div>
        {discarding ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">Discard your answers?</span>
            <button type="button" onClick={onConfirmDiscard} className="rounded-lg px-2 py-1 font-semibold text-(--ink-red) hover:bg-surface-2">
              Discard
            </button>
            <button type="button" onClick={onKeep} className="rounded-lg px-2 py-1 font-medium hover:bg-surface-2">
              Keep
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button type="button" onClick={onDiscard} className="rounded-xl px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg">
              Discard
            </button>
            <PrimaryButton onClick={onResume} className="py-2!">
              Resume <Icon name="chevron" className="h-4 w-4" />
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  );
}

/** The paper's instructions, shown while it is written; Start once it is ready. */
function ExamIntro({
  build,
  ready,
  onStart,
  onRetry,
  onCancel,
}: {
  build: ExamBuild | undefined;
  ready: ExamAttempt | undefined;
  onStart: (attempt: ExamAttempt) => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const size = ready?.size ?? build!.size;
  const blueprint = examBlueprint(size);
  const total = ready ? paperMarks(ready) : blueprintMarks(blueprint);
  const sectionState = (i: number): "ready" | "writing" | "failed" =>
    ready || build?.sections[i] ? "ready" : build?.failed[i] ? "failed" : "writing";
  const done = blueprint.sections.filter((_, i) => sectionState(i) === "ready").length;
  const failed = blueprint.sections.some((_, i) => sectionState(i) === "failed");
  const writing = blueprint.sections.some((_, i) => sectionState(i) === "writing");

  return (
    <div className="rise-in">
      <button type="button" onClick={onCancel} className="-ml-1 mb-4 inline-flex min-h-9 items-center gap-1 rounded-lg px-1.5 py-1 text-sm font-semibold text-muted hover:text-fg">
        <Icon name="back" className="h-4 w-4" /> Choose another paper
      </button>
      <div className="rounded-3xl border border-line bg-surface p-5 shadow-lift sm:p-7">
        <div className="text-sm font-bold text-accent">{blueprint.name}</div>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">
          {total} marks · {blueprint.minutes} minutes
        </h2>

        <ol className="mt-5 space-y-2">
          {blueprint.sections.map((s, i) => {
            const state = sectionState(i);
            const count = ready?.sections[i]?.questions.length ?? s.count;
            const { name } = kindTitle(s.kind);
            const each = kindInfo(s.kind).marks;
            return (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-2.5">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface text-xs font-bold text-muted shadow-card">{sectionLetter(i)}</span>
                <span className="min-w-0 flex-1 text-[15px]">
                  {count} × {name.toLowerCase()} <span className="text-muted">({each} {each === 1 ? "mark" : "marks"} each)</span>
                </span>
                {state === "ready" ? (
                  <span className="text-(--ink-green)" aria-label="ready">
                    <Icon name="check" className="h-4 w-4" />
                  </span>
                ) : state === "failed" ? (
                  <span className="text-xs font-semibold text-(--ink-red)">not written</span>
                ) : (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label={`writing ${KIND_PLURAL[s.kind]}`} />
                )}
              </li>
            );
          })}
        </ol>

        <h3 className="mt-6 font-bold">Before you start</h3>
        <ul className="mt-2 space-y-2 text-[15px] leading-relaxed">
          {[
            "The answers stay hidden until you hand the paper in.",
            "Type your answers, or write any of them on paper. You’ll mark those yourself afterwards, with the marking scheme.",
            "Typed answers are marked by an examiner, point by point, with a comment on each.",
            "The clock is a guide: when time is up you can finish what you’re writing.",
            "Your answers are saved on this device as you go. Leave and come back any time.",
          ].map((line) => (
            <li key={line} className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={!ready} onClick={() => ready && onStart(ready)} className="min-w-44 text-lg">
            {ready ? (
              <>
                Start exam <Icon name="chevron" className="h-5 w-5" />
              </>
            ) : (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Writing paper… {done}/{blueprint.sections.length}
              </>
            )}
          </PrimaryButton>
          {failed && !writing && (
            <button type="button" onClick={onRetry} className={`${SECONDARY} py-3`}>
              <Icon name="refresh" className="h-4 w-4" /> Try the missing sections again
            </button>
          )}
        </div>
        {!ready && !failed && <p className="mt-3 text-sm text-muted">Ceeq is writing a fresh paper for you, with questions you haven’t seen. It takes about a minute.</p>}
      </div>
    </div>
  );
}
