"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { TUTORS, type Tutor, type TutorId } from "@codeeaq/shared-types";
import { Icon, PrimaryButton } from "@/features/ui";
import { chooseTutor, useTutor } from "@/lib/tutor";
import { TUTOR_TINT, TutorFace } from "./TutorFace";

/** Plays one tutor's voice at a time: their hello, recorded ahead of time in public/tutors. */
function useVoicePreview() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    setPlaying(null);
  }, []);

  const play = useCallback((id: string) => {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.onended = () => setPlaying(null);
    }
    const el = audio.current;
    el.pause();
    el.src = `/tutors/${id}.wav`;
    setPlaying(id);
    el.play().catch(() => setPlaying(null));
  }, []);

  // Nothing goes on playing once the choice is closed.
  useEffect(() => () => audio.current?.pause(), []);
  return { playing, play, stop };
}

/** Three bars that move while a tutor's voice is playing. */
function Speaking() {
  return (
    <span className="flex h-3.5 items-end gap-0.5" aria-hidden>
      {[0, 160, 320].map((delay) => (
        <span key={delay} className="w-0.75 animate-[voice-bar_700ms_ease-in-out_infinite] rounded-full bg-current" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/** The tutors as cards to choose between, one of them `value`. Choosing one plays their voice. */
function TutorOptions({ value, onChange }: { value: TutorId; onChange: (id: TutorId) => void }) {
  const name = useId();
  const voice = useVoicePreview();
  const listen = (tutor: Tutor) => (voice.playing === tutor.id ? voice.stop() : voice.play(tutor.id));
  return (
    <div role="radiogroup" aria-label="Tutors" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {TUTORS.map((tutor) => {
        const chosen = tutor.id === value;
        const playing = voice.playing === tutor.id;
        return (
          <label
            key={tutor.id}
            className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border-2 bg-surface p-3.5 pb-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift has-focus-visible:ring-4 has-focus-visible:ring-accent/25 ${
              chosen ? "border-accent shadow-card" : "border-line"
            }`}
            style={chosen ? { background: `color-mix(in oklab, ${TUTOR_TINT[tutor.id]} 45%, var(--surface))` } : undefined}
          >
            <input
              type="radio"
              name={name}
              value={tutor.id}
              checked={chosen}
              onChange={() => {
                onChange(tutor.id);
                voice.play(tutor.id);
              }}
              className="sr-only"
            />
            <span className={`shrink-0 rounded-full transition ${playing ? "ring-4 ring-accent/30" : ""}`}>
              <TutorFace tutor={tutor} size={60} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block pr-6 text-lg leading-tight font-bold">{tutor.name}</span>
              <span className="mt-0.5 block text-sm font-semibold text-accent">{tutor.tagline}</span>
              <span className="mt-1 block text-sm leading-snug text-muted">{tutor.about}</span>
              <button
                type="button"
                onClick={(e) => {
                  // Only this button: the card itself would choose the tutor as well.
                  e.preventDefault();
                  listen(tutor);
                }}
                className={`mt-2.5 inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition ${
                  playing ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface text-fg hover:border-accent/40 hover:bg-accent-soft"
                }`}
                aria-label={playing ? `Stop ${tutor.name}’s voice` : `Hear ${tutor.name}’s voice`}
              >
                {playing ? <Speaking /> : <Icon name="play" className="h-3.5 w-3.5" />}
                {playing ? "Playing…" : "Hear voice"}
              </button>
            </span>
            {chosen && (
              <span className="absolute top-2.5 right-2.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-accent-fg shadow-accent" aria-hidden>
                <Icon name="check" className="h-3.5 w-3.5" />
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}

/**
 * The student's choice of tutor, in a dialog over the page. `onClose` is
 * given the tutor they confirmed, already saved as theirs, or null if they
 * closed it without choosing. `live` is set during a lesson, where the new
 * tutor takes over at once. `subtitle` says what the choice is for.
 */
export function TutorPicker({
  open,
  onClose,
  live = false,
  subtitle,
}: {
  open: boolean;
  onClose: (chosen: TutorId | null) => void;
  live?: boolean;
  subtitle?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    else if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      // Escape closes it without a choice.
      onCancel={(e) => {
        e.preventDefault();
        onClose(null);
      }}
      // So does a click on the dimmed page around it.
      onClick={(e) => e.target === e.currentTarget && onClose(null)}
      className="m-auto max-h-[92dvh] w-[min(58rem,calc(100vw-1.5rem))] overflow-hidden rounded-3xl border border-line bg-bg p-0 text-fg shadow-lift backdrop:bg-[rgb(20_23_51/0.45)] backdrop:backdrop-blur-sm open:animate-[ink-rise_220ms_ease-out]"
    >
      {open && <Choosing heading={heading} onClose={onClose} live={live} subtitle={subtitle} />}
    </dialog>
  );
}

/** What is in the dialog while it is open: it starts again from the student's tutor each time. */
function Choosing({ heading, onClose, live, subtitle }: { heading: string; onClose: (chosen: TutorId | null) => void; live: boolean; subtitle?: string }) {
  const current = useTutor();
  const [picked, setPicked] = useState<TutorId>(current.id as TutorId);
  const tutor = TUTORS.find((t) => t.id === picked) ?? current;
  const switching = live && picked !== current.id;
  return (
    <div className="flex max-h-[92dvh] flex-col">
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
        <div>
          <h2 id={heading} className="text-2xl font-bold tracking-tight">
            {live ? "Switch tutor" : "Pick your tutor"}
          </h2>
          <p className="mt-1 text-muted">
            {subtitle ?? "Every tutor teaches the same lessons."} Tap a tutor to hear their voice.
          </p>
        </div>
        <button
          onClick={() => onClose(null)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg"
          aria-label="Close"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-5 sm:px-7">
        <TutorOptions value={picked} onChange={setPicked} />
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-line bg-surface px-5 py-4 sm:px-7">
        <p className="mr-auto hidden text-sm text-muted sm:block">
          {live
            ? switching
              ? `${tutor.name} takes over straight away, from where you are.`
              : "The lesson is paused while you choose."
            : "You can switch tutors at any time during a lesson."}
        </p>
        <PrimaryButton
          onClick={() => {
            if (picked !== current.id) chooseTutor(picked);
            onClose(picked);
          }}
        >
          {switching ? `Switch to ${tutor.name}` : live ? "Back to the lesson" : `Learn with ${tutor.name}`}
        </PrimaryButton>
      </div>
    </div>
  );
}
