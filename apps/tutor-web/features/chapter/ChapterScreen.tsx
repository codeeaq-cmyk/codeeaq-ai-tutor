"use client";

import Link from "next/link";
import {
  bestAttempt,
  chapterMastery,
  moduleState,
  weakGoals,
  type ModulePlan,
  type ModuleProgress,
  type ModuleState,
  type WeakGoal,
} from "@codeeaq/shared-types";
import { useCallback, useState } from "react";
import { ExamView } from "@/features/exam/ExamView";
import { PracticeView } from "@/features/practice/PracticeView";
import { CARD, Icon, Logo, PRIMARY, SECONDARY, subjectLook, type IconName } from "@/features/ui";
import { useChapterPlan } from "@/lib/course";
import { useExams } from "@/lib/exam";
import { useChapterProgress } from "@/lib/progress";
import { dayLabel } from "@/lib/revise";
import { useNow } from "@/lib/storage";
import { useChapterTarget, type ChapterRouteProps, type ChapterTarget } from "@/lib/target";

/** The chapter page's three parts: lessons, the question bank and mock exams. */
type Tab = "learn" | "practice" | "exam";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "learn", label: "Learn", icon: "book" },
  { id: "practice", label: "Practice", icon: "pencil" },
  { id: "exam", label: "Exam", icon: "exam" },
];
const isTab = (value: unknown): value is Tab => TABS.some((t) => t.id === value);

export function ChapterScreen({ tab, ...props }: ChapterRouteProps & { tab?: string }) {
  const state = useChapterTarget(props);
  if (state.status === "missing") return <Missing />;
  if (state.status === "loading")
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-6" aria-busy>
        <div className="skeleton h-5 w-32 rounded-full" />
        <div className="skeleton mt-3 h-9 w-3/4 rounded-xl" />
        <div className="skeleton mt-6 h-14 rounded-2xl" />
        <div className="skeleton mt-6 h-40 rounded-2xl" />
      </main>
    );
  return <Chapter target={state.target} initialTab={isTab(tab) ? tab : "learn"} />;
}

export function Missing() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-lg text-muted">This chapter isn’t in your syllabus.</p>
      <Link href="/learn" className={PRIMARY}>Back to subjects</Link>
    </main>
  );
}

function Chapter({ target, initialTab }: { target: ChapterTarget; initialTab: Tab }) {
  const { state, retry } = useChapterPlan(target.key, target.ref);
  const progress = useChapterProgress(target.key);
  const examInProgress = !!useExams(target.key).current?.startedAt;
  const now = useNow();
  const [tab, setTabState] = useState<Tab>(initialTab);

  // The tab is kept in the address, so a reload or a shared link opens it again.
  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "learn") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const modules = state.status === "ready" ? state.plan.modules : [];
  const provisional = state.status === "ready" && state.provisional;
  const states = modules.map((m) => moduleState(progress?.modules[m.id]));
  // The first module not yet passed is where the student should go next.
  const nextIndex = states.findIndex((s) => s !== "passed");
  const passed = states.filter((s) => s === "passed").length;
  // Questions are spread over the chapter's modules and tagged with them, once they are known.
  const topics = provisional ? [] : modules.map((m) => m.title);
  const planKnown = state.status === "ready";
  const look = subjectLook(target.subject);
  const lessonFor = (topic: string) => {
    const found = modules.find((m) => m.title.toLowerCase() === topic.toLowerCase());
    return found && !provisional ? target.href(found.id) : undefined;
  };

  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-16">
      <header className="flex items-center justify-between gap-3 py-5 print:hidden">
        <Link
          href="/learn"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface py-1.5 pr-4 pl-2.5 text-sm font-semibold text-muted shadow-card transition hover:border-accent/40 hover:text-fg"
        >
          <Icon name="back" className="h-4.5 w-4.5" />
          All subjects
        </Link>
        <Link href="/learn" className="shrink-0 rounded-lg" aria-label="Ceeq: all subjects">
          <Logo size={30} />
        </Link>
      </header>

      <section className="mt-2 flex items-start gap-4">
        <span
          className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl max-sm:hidden"
          style={{ background: `color-mix(in oklab, ${look.tint} 12%, white)`, color: look.tint }}
          aria-hidden
        >
          <Icon name={look.icon} className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold" style={{ color: look.tint }}>
            {target.subject}
            {target.unit ? <span className="font-medium text-muted"> · {target.unit}</span> : null}
          </div>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-balance sm:text-3xl">{target.chapter}</h1>
          {modules.length > 0 && !provisional && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 max-w-60 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={modules.length} aria-valuenow={passed} aria-label="Modules passed">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${passed === modules.length ? "bg-(--ink-green)" : "bg-accent"}`}
                  style={{ width: `${Math.max(chapterMastery(progress) * 100, passed ? 0 : 3)}%` }}
                />
              </div>
              <span className="text-sm font-medium text-muted tabular-nums">
                {passed} of {modules.length} modules
              </span>
            </div>
          )}
        </div>
      </section>

      <div role="tablist" aria-label="Chapter" className={`mt-6 mb-6 grid grid-cols-3 gap-1 p-1.5 print:hidden ${CARD}`}>
        {TABS.map((t) => {
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`relative flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition duration-200 ${
                selected ? "bg-accent text-accent-fg shadow-accent" : "text-muted hover:bg-surface-2 hover:text-fg"
              }`}
            >
              <Icon name={t.icon} className="h-4.5 w-4.5" />
              {t.label}
              {t.id === "exam" && examInProgress && !selected && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-(--ink-amber) ring-2 ring-surface" aria-label="exam in progress" />
              )}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "practice" ? (
          <PracticeView target={target} topics={topics} ready={planKnown} />
        ) : tab === "exam" ? (
          <ExamView target={target} topics={topics} ready={planKnown} lessonFor={lessonFor} onPractice={() => setTab("practice")} />
        ) : (
          learnTab()
        )}
      </div>
    </main>
  );

  // The modules of the chapter. A plain function, not a component, so the cards keep their state between renders.
  function learnTab() {
    return state.status === "loading" ? (
        <div aria-busy>
          <p className="flex items-center gap-2 text-muted">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/20 border-t-accent" aria-hidden />
            Ceeq is planning this chapter…
          </p>
          <div className="mt-5 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-32 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {state.provisional && (
            <p className={`mb-4 px-4 py-3 text-sm text-muted ${CARD}`}>
              The chapter couldn’t be split into modules just now, so it’s offered as one lesson.{" "}
              <button onClick={retry} className="font-semibold text-accent">Try again</button>
            </p>
          )}
          <ol className="space-y-3">
            {modules.map((module, i) => (
              <ModuleCard
                key={module.id}
                number={i + 1}
                module={module}
                progress={progress?.modules[module.id]}
                state={states[i]}
                isNext={i === nextIndex}
                lessonHref={target.href(module.id)}
                quizHref={target.href(module.id, { quiz: true })}
                reviseHref={target.href(module.id, { revise: true })}
                weak={weakGoals(progress?.modules[module.id], now)}
                now={now}
              />
            ))}
          </ol>
          {modules.length > 0 && nextIndex === -1 && (
            <p className="mt-6 flex items-center justify-center gap-2.5 rounded-2xl bg-[#15803d]/10 px-5 py-4 text-center font-semibold text-(--ink-green)">
              <Icon name="trophy" className="h-5 w-5 shrink-0" />
              Chapter complete! Revisit any module or quiz whenever you like.
            </p>
          )}
          {modules.length > 0 && (
            <div className="mt-8">
              <h2 className="mb-3 text-xs font-bold tracking-wider text-muted uppercase">Test yourself</h2>
              <div className="grid gap-3 sm:grid-cols-2">
              <NextStep icon="pencil" title="Practice questions" note="1 mark to essays, with answers" onClick={() => setTab("practice")} />
              <NextStep icon="exam" title="Mock exam" note="Timed, marked like the board" onClick={() => setTab("exam")} />
              </div>
            </div>
          )}
        </>
      );
  }
}

function NextStep({ icon, title, note, onClick }: { icon: IconName; title: string; note: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        onClick();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      className={`group flex items-center gap-4 p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift ${CARD}`}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{note}</span>
      </span>
      <Icon name="chevron" className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

const STATE_LABEL: Record<ModuleState, string> = {
  new: "Not started",
  learning: "In progress",
  "quiz-ready": "Quiz ready",
  passed: "Passed",
};

function ModuleCard({
  number,
  module,
  progress,
  state,
  isNext,
  lessonHref,
  quizHref,
  reviseHref,
  weak,
  now,
}: {
  number: number;
  module: ModulePlan;
  progress: ModuleProgress | undefined;
  state: ModuleState;
  isNext: boolean;
  lessonHref: string;
  quizHref: string;
  reviseHref: string;
  /** The goals the student got wrong and has yet to put right. */
  weak: WeakGoal[];
  now: number;
}) {
  const best = bestAttempt(progress);
  const attempts = progress?.attempts.length ?? 0;
  const due = weak.filter((g) => g.due).length;
  const primary =
    state === "new"
      ? { href: lessonHref, label: "Start lesson" }
      : state === "learning"
        ? { href: lessonHref, label: "Continue lesson" }
        : state === "quiz-ready"
          ? { href: quizHref, label: best ? "Retry quiz" : "Take quiz" }
          : { href: lessonHref, label: "Revisit lesson" };
  const secondary =
    state === "quiz-ready"
      ? { href: lessonHref, label: "Revisit lesson" }
      : state === "passed"
        ? { href: quizHref, label: "Retake quiz" }
        : { href: quizHref, label: "Skip to quiz" };

  return (
    <li className={`relative rounded-2xl border bg-surface p-5 transition-colors ${isNext ? "border-accent/50 shadow-lift ring-4 ring-accent/8" : "border-line shadow-card"}`}>
      {isNext && (
        <span className="absolute -top-2.5 left-5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-fg shadow-accent">
          {state === "new" && number === 1 ? "Start here" : "Up next"}
        </span>
      )}
      <div className="flex items-start gap-4">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${
            state === "passed" ? "bg-(--ink-green) text-white" : isNext ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"
          }`}
        >
          {state === "passed" ? <Icon name="check" className="h-4 w-4" /> : number}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-lg leading-snug font-bold">{module.title}</h2>
            <span className={`text-sm font-medium ${state === "passed" ? "text-(--ink-green)" : "text-muted"}`}>
              {STATE_LABEL[state]}
              {best ? ` · best ${best.score}/${best.total}` : ""}
              {attempts > 1 ? ` · ${attempts} attempts` : ""}
              {due > 0 && <span className="text-(--ink-amber)"> · {due} to revise</span>}
            </span>
          </div>
          <ul className="mt-2 space-y-1 text-[15px] text-muted">
            {module.goals.map((goal, g) => {
              const status = progress?.goals[g] ?? "todo";
              const spot = weak.find((w) => w.index === g);
              return (
                <li key={g} className="flex gap-2">
                  <span
                    className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                      spot?.due ? "bg-(--ink-amber)" : status === "understood" ? "bg-(--ink-green)" : status === "todo" ? "bg-line" : "bg-accent"
                    }`}
                  />
                  <span>
                    {goal}
                    {spot && (
                      <span className={`ml-1.5 text-xs ${spot.due ? "text-(--ink-amber)" : ""}`}>
                        {spot.due ? "to revise" : `check ${dayLabel(spot.spot.dueAt, now)}`}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {due > 0 && (
              <Link href={reviseHref} className={`${PRIMARY} px-4! py-2! text-sm`}>
                Revise {due === 1 ? "1 topic" : `${due} topics`}
              </Link>
            )}
            <Link
              href={primary.href}
              className={`${due === 0 && (isNext || state === "quiz-ready") ? PRIMARY : SECONDARY} px-4! py-2! text-sm`}
            >
              {state !== "passed" && state !== "quiz-ready" && <Icon name="play" className="h-4 w-4" />}
              {primary.label}
            </Link>
            <Link href={secondary.href} className="rounded-xl px-3 py-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-fg">
              {secondary.label}
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}
