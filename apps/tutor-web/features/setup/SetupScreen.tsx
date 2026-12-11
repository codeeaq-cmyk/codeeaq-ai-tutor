"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BOARDS,
  CLASS_LEVELS,
  LANGUAGES,
  needsStream,
  parseProfile,
  STREAMS,
  type BoardId,
  type ClassLevel,
  type LanguageId,
  type StreamId,
  type TutorId,
} from "@codeeaq/shared-types";
import { AccountMenu } from "@/features/auth/AccountMenu";
import { CARD, Chip, Icon, PrimaryButton, Wordmark } from "@/features/ui";
import { saveProfile, useProfile } from "@/lib/profile";
import { useHydrated } from "@/lib/storage";

export function SetupScreen({ editing }: { editing: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const saved = useProfile();

  // Returning students go straight to their subjects.
  useEffect(() => {
    if (hydrated && saved && !editing) router.replace("/learn");
  }, [hydrated, saved, editing, router]);

  if (!hydrated || (saved && !editing)) return null;
  return <SetupForm key={saved ? "edit" : "new"} initial={saved} onDone={() => router.push("/learn")} />;
}

function SetupForm({
  initial,
  onDone,
}: {
  initial?: { board: BoardId; classLevel: ClassLevel; stream?: StreamId; language: LanguageId; tutor?: TutorId };
  onDone: () => void;
}) {
  const [board, setBoard] = useState<BoardId>(initial?.board ?? "cbse");
  const [classLevel, setClassLevel] = useState<ClassLevel | null>(initial?.classLevel ?? null);
  const [stream, setStream] = useState<StreamId | undefined>(initial?.stream);
  const [language, setLanguage] = useState<LanguageId>(initial?.language ?? "en");

  // The tutor is chosen after a chapter (see LearnScreen); a choice already made is kept.
  const profile = parseProfile({ board, classLevel, stream, language, tutor: initial?.tutor });

  const showStream = classLevel !== null && needsStream(classLevel);
  let step = 0;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-5 py-6 sm:py-8">
      <header className="flex items-center justify-between">
        <Wordmark href="/" />
        <AccountMenu />
      </header>
      <div className="mt-10 sm:mt-14">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent">
          <Icon name="sparkle" className="h-4 w-4" />
          {initial ? "Change what you study" : "Let’s get you set up"}
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl">Learn every chapter, out loud.</h1>
        <p className="mt-2 text-lg text-muted">Tell Ceeq what you study. Your whole syllabus appears, ready to learn.</p>
      </div>

      <div className="mt-8 flex flex-col gap-4">
        <Field step={++step} label="Your board" done>
          {BOARDS.map((b) => (
            <Chip key={b.id} selected={board === b.id} onClick={() => setBoard(b.id)}>
              {b.name}
            </Chip>
          ))}
        </Field>

        <Field step={++step} label="Your class" done={classLevel !== null}>
          <div className="grid w-full grid-cols-4 gap-2 sm:grid-cols-6">
            {CLASS_LEVELS.map((c) => (
              <Chip key={c} selected={classLevel === c} onClick={() => setClassLevel(c)} className="px-0 tabular-nums" aria-label={`Class ${c}`}>
                {c}
              </Chip>
            ))}
          </div>
        </Field>

        {showStream && (
          <Field step={++step} label="Your stream" done={!!stream}>
            {STREAMS.map((s) => (
              <Chip key={s.id} selected={stream === s.id} onClick={() => setStream(s.id)}>
                {s.name}
              </Chip>
            ))}
          </Field>
        )}

        <Field step={++step} label="Lessons in" note="The language your tutor teaches in." done>
          {LANGUAGES.map((l) => (
            <Chip key={l.id} selected={language === l.id} onClick={() => setLanguage(l.id)}>
              {l.name}
            </Chip>
          ))}
        </Field>
      </div>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-linear-to-t from-bg from-65% to-transparent px-5 pt-10 pb-4">
        <PrimaryButton
          className="w-full text-lg"
          disabled={!profile}
          onClick={() => {
            if (!profile) return;
            saveProfile(profile);
            onDone();
          }}
        >
          {profile ? "Show my syllabus" : classLevel === null ? "Choose your class" : "Choose your stream"}
          {profile && <Icon name="chevron" className="h-5 w-5" />}
        </PrimaryButton>
      </div>
    </main>
  );
}

function Field({ step, label, note, done, children }: { step: number; label: string; note?: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={`p-5 sm:p-6 ${CARD}`}>
      <div className="mb-4 flex items-center gap-3">
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold transition-colors ${
            done ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"
          }`}
          aria-hidden
        >
          {done ? <Icon name="check" className="h-4 w-4" /> : step}
        </span>
        <div>
          <h2 className="font-semibold">{label}</h2>
          {note && <p className="text-sm text-muted">{note}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}
