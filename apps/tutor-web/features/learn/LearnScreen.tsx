"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  boardName,
  chapterMastery,
  languageName,
  moduleState,
  slugify,
  streamName,
  type StudentProfile,
  type Subject,
  type Syllabus,
} from "@codeeaq/shared-types";
import { AccountMenu } from "@/features/auth/AccountMenu";
import { CARD, Icon, PrimaryButton, ProgressRing, subjectLook, Wordmark } from "@/features/ui";
import { TutorPicker } from "@/features/tutors/TutorPicker";
import { classKey, useProfile } from "@/lib/profile";
import { chapterKey, useAllProgress } from "@/lib/progress";
import { modulesToRevise } from "@/lib/revise";
import { useHydrated, useNow } from "@/lib/storage";
import { useSyllabus } from "@/lib/syllabus";
import { ToRevise } from "./ToRevise";

export function LearnScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useProfile();

  useEffect(() => {
    if (hydrated && !profile) router.replace("/");
  }, [hydrated, profile, router]);

  if (!profile) return null;
  return <Learn profile={profile} />;
}

function Learn({ profile }: { profile: StudentProfile }) {
  const { state, retry } = useSyllabus(profile);
  const now = useNow();
  const summary = [boardName(profile.board), `Class ${profile.classLevel}`, streamName(profile.stream)].filter(Boolean).join(" · ");
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pb-20">
      <header className="flex items-center justify-between gap-3 py-5">
        <Wordmark />
        <div className="flex items-center gap-2">
          <Link
            href="/?edit=1"
            className="flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pr-3.5 pl-3 text-sm font-medium shadow-card transition hover:border-accent/40 hover:bg-accent-soft"
            aria-label={`${summary}, lessons in ${languageName(profile.language)}. Change`}
          >
            <Icon name="settings" className="h-4 w-4 text-accent" />
            <span className="max-sm:hidden">{summary} <span className="text-muted">· {languageName(profile.language)}</span></span>
            <span className="sm:hidden">Class {profile.classLevel}</span>
          </Link>
          <AccountMenu />
        </div>
      </header>

      <div className="mt-4 mb-6 sm:mt-8">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{greeting}!</h1>
        <p className="mt-1.5 text-lg text-muted">What would you like to learn today?</p>
      </div>

      {state.status === "loading" && <LoadingSyllabus summary={summary} />}
      {state.status === "error" && (
        <div className={`mt-8 p-6 ${CARD}`}>
          <h2 className="text-lg font-semibold">Couldn’t load the {summary} syllabus</h2>
          <p className="mt-1 text-muted">{state.message}</p>
          <PrimaryButton className="mt-4" onClick={retry}>
            <Icon name="refresh" className="h-4.5 w-4.5" />
            Try again
          </PrimaryButton>
          <div className="mt-8 border-t border-line pt-6">
            <CustomChapter />
          </div>
        </div>
      )}
      {state.status === "ready" && <Subjects profile={profile} syllabus={state.syllabus} now={now} />}
    </main>
  );
}

function LoadingSyllabus({ summary }: { summary: string }) {
  return (
    <div aria-busy>
      <p className="flex items-center gap-2 text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/20 border-t-accent" aria-hidden />
        Getting the latest {summary} syllabus…
      </p>
      <div className="mt-6 flex gap-2">
        {[110, 120, 130, 96, 90].map((w, i) => (
          <div key={i} className="skeleton h-11 rounded-full" style={{ width: w }} />
        ))}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton h-24 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function Subjects({ profile, syllabus, now }: { profile: StudentProfile; syllabus: Syllabus; now: number }) {
  const cls = classKey(profile);
  const progress = useAllProgress();
  // What slipped in practice or a quiz, across every subject: the student's reminder to revise.
  const toRevise = useMemo(() => modulesToRevise(progress, cls, syllabus, now), [progress, cls, syllabus, now]);
  const [subjectId, setSubjectId] = useState(syllabus.subjects[0]?.id);
  const router = useRouter();
  // A chapter chosen here is learnt with a tutor the student picks next.
  const [chosen, setChosen] = useState<{ href: string; title: string } | null>(null);
  const subject = syllabus.subjects.find((s) => s.id === subjectId) ?? syllabus.subjects[0];

  // The chapter touched most recently in this class, to pick up where they left off.
  const resume = useMemo(() => {
    let best: { subject: Subject; chapterId: string; title: string; at: number; done: number; total: number } | null = null;
    for (const s of syllabus.subjects) {
      for (const c of s.chapters) {
        const p = progress[chapterKey(cls, s.id, c.id)];
        if (p?.updatedAt && (!best || p.updatedAt > best.at) && chapterMastery(p) < 1) {
          best = { subject: s, chapterId: c.id, title: c.title, at: p.updatedAt, done: p.plan.modules.filter((m) => moduleState(p.modules[m.id]) === "passed").length, total: p.plan.modules.length };
        }
      }
    }
    return best;
  }, [progress, syllabus, cls]);

  const units = useMemo(() => {
    const groups: { unit?: string; chapters: Subject["chapters"] }[] = [];
    for (const c of subject?.chapters ?? []) {
      const last = groups.at(-1);
      if (last && last.unit === c.unit) last.chapters.push(c);
      else groups.push({ unit: c.unit, chapters: [c] });
    }
    return groups;
  }, [subject]);

  if (!subject) return null;
  const look = subjectLook(subject.name);
  const chapterProgress = subject.chapters.map((c) => progress[chapterKey(cls, subject.id, c.id)]);
  const started = chapterProgress.filter((p) => p?.updatedAt).length;
  const done = chapterProgress.filter((p) => p && chapterMastery(p) >= 1).length;
  let number = 0;

  return (
    <>
      {resume && <Resume resume={resume} />}
      <ToRevise modules={toRevise} now={now} />

      <nav
        className="no-scrollbar sticky top-0 z-20 -mx-5 mt-6 flex gap-2 overflow-x-auto bg-bg/85 px-5 py-3 backdrop-blur-md"
        aria-label="Subjects"
      >
        {syllabus.subjects.map((s) => {
          const selected = s.id === subject.id;
          const { icon, tint } = subjectLook(s.name);
          return (
            <button
              key={s.id}
              onClick={() => setSubjectId(s.id)}
              aria-current={selected}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-2 pr-4 pl-2.5 text-[15px] font-semibold transition duration-200 ${
                selected ? "border-transparent bg-fg text-white shadow-lift" : "border-line bg-surface text-fg shadow-card hover:border-accent/40"
              }`}
            >
              <span
                className="grid h-7 w-7 place-items-center rounded-full"
                style={{ background: selected ? "rgb(255 255 255 / 0.15)" : `color-mix(in oklab, ${tint} 12%, transparent)`, color: selected ? "white" : tint }}
              >
                <Icon name={icon} className="h-4 w-4" />
              </span>
              {s.name}
            </button>
          );
        })}
      </nav>

      <section className="mt-3 flex items-center gap-4" aria-label={`${subject.name} progress`}>
        <span
          className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl"
          style={{ background: `color-mix(in oklab, ${look.tint} 12%, white)`, color: look.tint }}
        >
          <Icon name={look.icon} className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold tracking-tight">{subject.name}</h2>
          <p className="text-sm text-muted">
            {subject.chapters.length} chapters
            {started > 0 && ` · ${started} started`}
            {done > 0 && ` · ${done} complete`}
          </p>
        </div>
      </section>

      <div className="mt-5 space-y-7">
        {units.map((group, g) => (
          <section key={g}>
            {group.unit && <h3 className="mb-3 text-xs font-bold tracking-wider text-muted uppercase">{group.unit}</h3>}
            <ul className="grid gap-3 sm:grid-cols-2">
              {group.chapters.map((c) => {
                number++;
                const p = progress[chapterKey(cls, subject.id, c.id)];
                const mastery = chapterMastery(p);
                const complete = !!p && mastery >= 1;
                return (
                  <li key={c.id}>
                    <Link
                      href={`/learn/${subject.id}/${c.id}`}
                      onClick={(e) => {
                        // Opening it in a new tab, or the like, skips the choice.
                        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        setChosen({ href: `/learn/${subject.id}/${c.id}`, title: c.title });
                      }}
                      className={`group flex h-full items-center gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift ${CARD}`}
                    >
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold tabular-nums ${complete ? "bg-(--ink-green) text-white" : ""}`}
                        style={complete ? undefined : { background: `color-mix(in oklab, ${look.tint} 10%, white)`, color: look.tint }}
                      >
                        {complete ? <Icon name="check" className="h-5 w-5" /> : number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-semibold leading-snug">{c.title}</span>
                        <span className="mt-1 block text-sm text-muted">
                          {complete ? "Complete" : p?.updatedAt ? `${Math.round(mastery * 100)}% done` : "Not started"}
                        </span>
                      </span>
                      {p?.updatedAt && !complete ? (
                        <ProgressRing value={mastery} size={28} />
                      ) : (
                        <Icon name="chevron" className="h-5 w-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <TutorPicker
        open={!!chosen}
        subtitle={chosen ? `Who would you like to learn “${chosen.title}” with?` : undefined}
        onClose={(tutor) => {
          setChosen(null);
          if (tutor && chosen) router.push(chosen.href);
        }}
      />

      <p className="mt-10 px-1 text-xs text-muted">
        {syllabus.source === "curated" ? "Syllabus" : "Syllabus compiled by AI from official sources — may contain mistakes"}
        {syllabus.edition ? ` · ${syllabus.edition}` : ""}
      </p>
      <details className={`group mt-4 p-0 ${CARD}`}>
        <summary className="flex list-none items-center gap-3 rounded-2xl p-4 font-semibold [&::-webkit-details-marker]:hidden">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">
            <Icon name="plus" className="h-4.5 w-4.5" />
          </span>
          Learn something not listed
          <Icon name="chevron" className="ml-auto h-4 w-4 text-muted transition-transform group-open:rotate-90" />
        </summary>
        <div className="px-4 pb-4">
          <CustomChapter />
        </div>
      </details>
    </>
  );
}

/** The chapter the student was last on, a tap away. */
function Resume({ resume }: { resume: { subject: Subject; chapterId: string; title: string; done: number; total: number } }) {
  const share = resume.total ? resume.done / resume.total : 0;
  return (
    <Link
      href={`/learn/${resume.subject.id}/${resume.chapterId}`}
      className="group relative mb-3 flex items-center gap-4 overflow-hidden rounded-2xl bg-linear-to-br from-[#4f46e5] to-[#7c3aed] p-5 text-white shadow-lift transition duration-200 hover:-translate-y-0.5"
    >
      <div className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-white/10 blur-xl" aria-hidden />
      <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25">
        <Icon name="play" className="h-5 w-5" />
      </span>
      <div className="relative min-w-0 flex-1">
        <div className="text-sm font-medium text-white/80">Continue · {resume.subject.name}</div>
        <div className="truncate text-lg font-bold">{resume.title}</div>
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(share * 100, 4)}%` }} />
          </div>
          <span className="text-sm text-white/85 tabular-nums">
            {resume.done}/{resume.total || "–"} modules
          </span>
        </div>
      </div>
      <Icon name="chevron" className="relative h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Starts a lesson on any subject and chapter the student types in. */
function CustomChapter() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [chapter, setChapter] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const s = subject.trim();
    const c = chapter.trim();
    if (!s || !c) return;
    const query = new URLSearchParams({ subject: s, chapter: c });
    router.push(`/learn/custom/${slugify(`${s}-${c}`)}?${query}`);
  }

  const input = "w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15";
  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
      <input className={input} placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={80} />
      <input className={input} placeholder="Chapter or topic" value={chapter} onChange={(e) => setChapter(e.target.value)} maxLength={150} />
      <PrimaryButton type="submit" disabled={!subject.trim() || !chapter.trim()}>Learn</PrimaryButton>
    </form>
  );
}
