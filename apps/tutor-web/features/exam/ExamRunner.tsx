"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { examBlueprint, sectionLetter, type QuestionKind } from "@codeeaq/shared-types";
import { MathText } from "@/features/board/MathText";
import { kindTitle, lengthHint, RichText, Tag } from "@/features/questions/parts";
import { Icon } from "@/features/ui";
import { handIn, saveCurrent } from "@/lib/exam";
import { clock, isAnswered, marksText, paperMarks, paperQuestions, wordCount, type ExamAttempt, type ExamResponse } from "@/lib/examScore";

const LETTERS = ["A", "B", "C", "D"];
/** Rows of the answer box, by how long the answer should be. */
const ROWS: Partial<Record<QuestionKind, number>> = { one: 2, two: 5, three: 7, case: 9, long: 10, essay: 16 };

/**
 * The paper, one question at a time, over the whole page so nothing else
 * distracts. Answers are kept on the device as they are written; leaving keeps
 * the paper and stops its clock until the student comes back.
 */
export function ExamRunner({
  chapterKey,
  chapter,
  initial,
  onLeave,
  onHandedIn,
}: {
  chapterKey: string;
  chapter: string;
  initial: ExamAttempt;
  onLeave: () => void;
  onHandedIn: (id: string) => void;
}) {
  const [attempt, setAttempt] = useState(initial);
  const [openedAt] = useState(() => Date.now());
  const [now, setNow] = useState(openedAt);
  const [confirming, setConfirming] = useState(false);
  const [timeUpSeen, setTimeUpSeen] = useState(false);
  const questions = paperQuestions(attempt);
  const { q, section, number } = questions[attempt.at];
  const response = attempt.responses[q.id];
  const blueprint = examBlueprint(attempt.size);
  const total = paperMarks(attempt);
  const elapsed = initial.elapsedMs + (now - openedAt);
  const left = attempt.minutes * 60_000 - elapsed;
  const answered = questions.filter((p) => isAnswered(p.q, attempt.responses[p.q.id])).length;

  // Kept on the device: shortly after each change, every few seconds for the clock, and as the page is hidden.
  const latest = useRef({ attempt, openedAt });
  useEffect(() => {
    latest.current = { attempt, openedAt };
  }, [attempt, openedAt]);
  const save = useCallback(() => {
    const { attempt: a, openedAt: opened } = latest.current;
    saveCurrent(chapterKey, { ...a, elapsedMs: initial.elapsedMs + (Date.now() - opened) });
  }, [chapterKey, initial.elapsedMs]);
  useEffect(() => {
    const t = setTimeout(save, 400);
    return () => clearTimeout(t);
  }, [attempt, save]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const keep = setInterval(save, 15_000);
    const hidden = () => document.visibilityState === "hidden" && save();
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(tick);
      clearInterval(keep);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [save]);

  // The page behind stays still while the paper is open.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const go = useCallback((at: number) => setAttempt((a) => ({ ...a, at: Math.min(Math.max(at, 0), paperQuestions(a).length - 1) })), []);
  const respond = useCallback(
    (change: ExamResponse | undefined) =>
      setAttempt((a) => {
        const id = paperQuestions(a)[a.at].q.id;
        const responses = { ...a.responses };
        if (change && Object.keys(change).length) responses[id] = change;
        else delete responses[id];
        return { ...a, responses };
      }),
    [],
  );
  const toggleFlag = () =>
    setAttempt((a) => ({ ...a, flagged: a.flagged.includes(q.id) ? a.flagged.filter((id) => id !== q.id) : [...a.flagged, q.id] }));

  const leave = () => {
    save();
    onLeave();
  };
  const submit = () => {
    const done = handIn(chapterKey, { ...attempt, elapsedMs: elapsed });
    onHandedIn(done.id);
  };

  // Keyboard: arrows move between questions; 1–4 or A–D answer multiple choice.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirming || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(attempt.at + 1);
      else if (e.key === "ArrowLeft") go(attempt.at - 1);
      else if (q.kind === "mcq" && e.key.length === 1) {
        const option = "1234".includes(e.key) ? Number(e.key) - 1 : "abcd".indexOf(e.key.toLowerCase());
        if (option >= 0) respond({ choice: option });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [attempt.at, confirming, go, q.kind, respond]);

  // The current question's button is kept in view in the navigator.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-at="${attempt.at}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [attempt.at]);

  const last = attempt.at === questions.length - 1;
  const flagged = attempt.flagged.includes(q.id);
  const { name, marks } = kindTitle(q.kind);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg" role="dialog" aria-modal aria-label={`${blueprint.name}: ${chapter}`}>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={leave}
            className="-ml-1 inline-flex items-center gap-1.5 rounded-lg p-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg"
            title="Your answers are kept. Come back any time."
          >
            <Icon name="close" />
            <span className="hidden sm:inline">Save &amp; leave</span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold leading-tight">{blueprint.name}</div>
            <div className="truncate text-xs text-muted">
              {chapter} · {total} marks
            </div>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
              left <= 0 ? "bg-[color-mix(in_oklab,var(--ink-amber)_18%,transparent)] text-(--ink-amber)" : left < 5 * 60_000 ? "text-(--ink-amber)" : "text-fg"
            }`}
            aria-label={left > 0 ? `${clock(left)} left` : `Over time by ${clock(-left)}`}
          >
            <Icon name="clock" className="h-4 w-4" />
            {left > 0 ? clock(left) : `+${clock(-left)}`}
          </div>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-fg shadow-accent transition hover:bg-accent-strong active:scale-[0.98]"
          >
            Hand in
          </button>
        </div>

        <div ref={strip} className="no-scrollbar mx-auto flex max-w-4xl gap-1.5 overflow-x-auto px-4 pb-2.5">
          {attempt.sections.map((s, si) => (
            <div key={si} className="flex shrink-0 items-center gap-1.5">
              <span className="px-1 text-xs font-semibold text-muted">{sectionLetter(si)}</span>
              {questions
                .filter((p) => p.section === si)
                .map((p) => {
                  const at = p.number - 1;
                  const done = isAnswered(p.q, attempt.responses[p.q.id]);
                  const flag = attempt.flagged.includes(p.q.id);
                  return (
                    <button
                      key={p.q.id}
                      type="button"
                      data-at={at}
                      onClick={() => go(at)}
                      aria-label={`Question ${p.number}${done ? ", answered" : ""}${flag ? ", flagged" : ""}`}
                      aria-current={at === attempt.at}
                      className={`relative grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-xs font-semibold tabular-nums transition-colors ${
                        done ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg"
                      } ${at === attempt.at ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}
                    >
                      {p.number}
                      {flag && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-(--ink-amber)" />}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </header>

      {left <= 0 && !timeUpSeen && (
        <div className="rise-in border-b border-line bg-[color-mix(in_oklab,var(--ink-amber)_12%,var(--surface))]">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <Icon name="clock" className="h-4 w-4 text-(--ink-amber)" />
            <span className="flex-1 font-medium">Time’s up! Finish the answer you’re on, then hand in your paper.</span>
            <button type="button" onClick={() => setConfirming(true)} className="font-semibold text-accent">Hand in now</button>
            <button type="button" onClick={() => setTimeUpSeen(true)} className="font-medium text-muted hover:text-fg">Keep going</button>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto">
        <div key={q.id} className="rise-in mx-auto max-w-3xl px-5 py-6 sm:py-8">
          <div className="text-sm font-medium text-muted">
            Section {sectionLetter(section)} · {name} · {marks}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-sm font-semibold tabular-nums">
              Question {number} <span className="font-normal text-muted">of {questions.length}</span>
            </span>
            <Tag tone="accent">
              {marksText(q.marks)} {q.marks === 1 ? "mark" : "marks"}
            </Tag>
            <button
              type="button"
              onClick={toggleFlag}
              aria-pressed={flagged}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium transition-colors ${
                flagged ? "bg-[color-mix(in_oklab,var(--ink-amber)_16%,transparent)] text-(--ink-amber)" : "text-muted hover:bg-surface-2 hover:text-fg"
              }`}
              title="Mark this question to come back to"
            >
              <Icon name="flag" className="h-4 w-4" />
              {flagged ? "Flagged" : "Flag"}
            </button>
          </div>

          <RichText text={q.question} className="mt-4 text-lg leading-relaxed sm:text-xl" />

          {q.kind === "mcq" && q.options ? (
            <div className="mt-6 space-y-3" role="radiogroup" aria-label="Options">
              {q.options.map((option, i) => {
                const chosen = response?.choice === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => respond(chosen ? undefined : { choice: i })}
                    className={`flex w-full items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left text-base transition-colors sm:text-lg ${
                      chosen ? "border-accent bg-accent-soft" : "border-line hover:border-accent/40"
                    }`}
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm font-semibold ${chosen ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"}`}
                    >
                      {LETTERS[i]}
                    </span>
                    <span className="min-w-0">
                      <MathText text={option} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <WrittenAnswer kind={q.kind} response={response} onChange={respond} />
          )}
        </div>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-3">
          <button
            type="button"
            onClick={() => go(attempt.at - 1)}
            disabled={attempt.at === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-line px-3.5 py-2.5 font-medium hover:border-accent/40 disabled:opacity-30"
          >
            <Icon name="back" className="h-4 w-4" /> <span className="hidden sm:inline">Previous</span>
          </button>
          <div className="flex-1 text-center text-sm text-muted">
            <span className="font-semibold tabular-nums text-fg">{answered}</span> of {questions.length} answered
          </div>
          {last ? (
            <button type="button" onClick={() => setConfirming(true)} className="inline-flex items-center gap-1 rounded-xl bg-accent px-4 py-2.5 font-semibold text-accent-fg shadow-accent transition hover:bg-accent-strong active:scale-[0.98]">
              Finish <Icon name="chevron" className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(attempt.at + 1)}
              className={`inline-flex items-center gap-1 rounded-xl px-4 py-2.5 font-semibold ${
                isAnswered(q, response) ? "bg-accent text-accent-fg shadow-accent transition hover:bg-accent-strong active:scale-[0.98]" : "border border-line hover:border-accent/40"
              }`}
            >
              {isAnswered(q, response) ? "Next" : "Skip"} <Icon name="chevron" className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>

      {confirming && (
        <HandInDialog
          attempt={attempt}
          onCancel={() => setConfirming(false)}
          onGoTo={(at) => {
            setConfirming(false);
            go(at);
          }}
          onConfirm={submit}
        />
      )}
    </div>
  );
}

function WrittenAnswer({
  kind,
  response,
  onChange,
}: {
  kind: QuestionKind;
  response: ExamResponse | undefined;
  onChange: (r: ExamResponse | undefined) => void;
}) {
  const hint = lengthHint(kind);
  const words = wordCount(response?.text);
  if (response?.onPaper) {
    return (
      <div className="mt-6 flex items-start gap-4 rounded-2xl border border-line bg-surface shadow-card p-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <Icon name="paper" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">You’re writing this answer on paper</p>
          <p className="mt-1 text-sm text-muted">
            {hint ? `${hint}. ` : ""}After you hand in, you’ll tick off the marking scheme against what you wrote to give yourself marks.
          </p>
          <button type="button" onClick={() => onChange(response.text ? { text: response.text } : undefined)} className="mt-3 text-sm font-semibold text-accent">
            Type it here instead
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-6">
      <textarea
        value={response?.text ?? ""}
        onChange={(e) => onChange(e.target.value ? { text: e.target.value } : undefined)}
        rows={ROWS[kind] ?? 6}
        placeholder="Type your answer…"
        spellCheck
        className="plain-focus w-full resize-y rounded-2xl border-2 border-line bg-surface px-4 py-3 text-base leading-relaxed transition-colors focus:border-accent sm:text-lg"
        aria-label="Your answer"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          <span className="tabular-nums">{words}</span> {words === 1 ? "word" : "words"}
          {hint ? ` · ${hint.replace("Answer in", "aim for")}` : ""}
        </span>
        <button type="button" onClick={() => onChange({ onPaper: true, ...(response?.text ? { text: response.text } : {}) })} className="inline-flex items-center gap-1.5 font-medium hover:text-fg">
          <Icon name="paper" className="h-4 w-4" /> Write on paper instead
        </button>
      </div>
    </div>
  );
}

function HandInDialog({
  attempt,
  onCancel,
  onGoTo,
  onConfirm,
}: {
  attempt: ExamAttempt;
  onCancel: () => void;
  onGoTo: (at: number) => void;
  onConfirm: () => void;
}) {
  const questions = paperQuestions(attempt);
  const blank = questions.filter((p) => !isAnswered(p.q, attempt.responses[p.q.id]));
  const flagged = questions.filter((p) => attempt.flagged.includes(p.q.id));
  const onPaper = questions.filter((p) => attempt.responses[p.q.id]?.onPaper).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-60 grid place-items-center bg-black/50 p-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal
        aria-labelledby="hand-in-title"
        className="rise-in w-full max-w-md rounded-2xl border border-line bg-surface shadow-card p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="hand-in-title" className="text-xl font-bold tracking-tight">
          Hand in your paper?
        </h2>
        <p className="mt-1 text-muted">
          You’ve answered <span className="font-semibold text-fg">{questions.length - blank.length}</span> of {questions.length} questions.
        </p>
        <ul className="mt-4 space-y-2 text-[15px]">
          {blank.length > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-(--ink-amber)" />
              <span>
                {blank.length === 1 ? "1 question is" : `${blank.length} questions are`} unanswered and will get 0.{" "}
                <button type="button" onClick={() => onGoTo(blank[0].number - 1)} className="font-semibold text-accent">
                  Go to Q{blank[0].number}
                </button>
              </span>
            </li>
          )}
          {flagged.length > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-(--ink-amber)" />
              <span>
                {flagged.length === 1 ? "1 question is" : `${flagged.length} questions are`} flagged to come back to.{" "}
                <button type="button" onClick={() => onGoTo(flagged[0].number - 1)} className="font-semibold text-accent">
                  Go to Q{flagged[0].number}
                </button>
              </span>
            </li>
          )}
          {onPaper > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" />
              <span>{onPaper === 1 ? "1 answer is" : `${onPaper} answers are`} on paper: you’ll mark {onPaper === 1 ? "it" : "them"} with the marking scheme.</span>
            </li>
          )}
          <li className="flex items-start gap-2.5 text-muted">
            <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-(--ink-green)" />
            <span>Then you’ll see every answer, your marks and the examiner’s comments.</span>
          </li>
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-xl border border-line px-4 py-2.5 font-medium hover:border-accent/40">
            Keep working
          </button>
          <button type="button" onClick={onConfirm} autoFocus className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-fg shadow-accent transition hover:bg-accent-strong active:scale-[0.98]">
            Hand in
          </button>
        </div>
      </div>
    </div>
  );
}
