"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CARD, Icon, Logo, Wordmark, type IconName } from "@/features/ui";
import { signInWithGoogle, useAccount } from "@/lib/account";
import { USING_EMULATORS } from "@/lib/firebase";

/** Sign in with a Google account, the only way in. `next` is where to go afterwards. */
export function LoginScreen({ next }: { next: string }) {
  const router = useRouter();
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signedIn = account.status === "signed-in";
  useEffect(() => {
    if (signedIn) router.replace(next);
  }, [signedIn, next, router]);

  async function onGoogle() {
    setBusy(true);
    setError(null);
    try {
      // Signed in: the effect above takes the student on. Closed without signing in: nothing to say.
      if (!(await signInWithGoogle())) setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-6xl gap-10 px-5 py-6 sm:py-10 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16 lg:px-10">
      <Welcome />

      <div className="w-full max-w-md justify-self-center lg:justify-self-end">
        <div className="lg:hidden">
          <Wordmark href="/login" />
          <p className="mt-6 text-2xl leading-snug font-bold tracking-tight text-balance">Your tutor for every chapter, out loud.</p>
        </div>
        {/* Signed in already, or just now: the next page is on its way. */}
        {account.status !== "signed-out" ? (
          <div className="mt-16 flex justify-center" aria-busy>
            <span className="skeleton h-10 w-10 rounded-full" />
          </div>
        ) : (
          <section className={`mt-8 p-6 sm:p-8 lg:mt-0 ${CARD} shadow-lift`} aria-labelledby="sign-in-title">
            <h1 id="sign-in-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome to Ceeq
            </h1>
            <p className="mt-1.5 text-muted">Sign in with your Google account to start learning.</p>

            <button
              type="button"
              onClick={() => void onGoogle()}
              disabled={busy}
              aria-describedby={error ? "google-error" : undefined}
              className="mt-7 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl border border-line bg-surface px-5 text-lg font-semibold shadow-card transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift focus-visible:ring-4 focus-visible:ring-accent/20 active:translate-y-0 disabled:translate-y-0 disabled:opacity-60 disabled:shadow-card"
            >
              {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden /> : <GoogleMark />}
              {busy ? "Opening Google…" : "Continue with Google"}
            </button>
            <p id="google-error" role="alert" className="mt-3 min-h-5 text-sm font-medium text-(--ink-red)">
              {error}
            </p>

            <p className="mt-3 flex items-start gap-2 text-sm text-muted">
              <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0" />
              Your class and lesson progress stay with your Google account, so you can carry on from any device.
            </p>

            {USING_EMULATORS && (
              <p className="mt-5 rounded-xl border border-dashed border-line bg-surface-2 px-4 py-3 text-sm text-muted">
                Running locally: Google opens a test window where you can make up an account.
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

/** Google's mark, as Google asks it to be shown on a button that signs in with Google. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

const PROMISES: { icon: IconName; title: string; note: string }[] = [
  { icon: "mic", title: "Learn out loud", note: "Talk with Ceeq like a teacher beside you, and ask anything." },
  { icon: "pencil", title: "See it on the board", note: "Every idea is drawn and written as Ceeq explains it." },
  { icon: "exam", title: "Practise and test yourself", note: "Questions from 1 mark to essays, and timed mock exams." },
];

/** What Ceeq is, beside the form on a wide screen and above it on a phone. */
function Welcome() {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#4f46e5] via-[#5b4ff0] to-[#7c3aed] p-7 text-white shadow-lift sm:p-10 max-lg:hidden">
      {/* Soft shapes for depth: decoration only. */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-fuchsia-300/20 blur-3xl" aria-hidden />
      <div className="relative">
        <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-white shadow-sm">
            <Logo size={28} />
          </span>
          ceeq
        </div>
        <h2 className="mt-10 text-4xl leading-tight font-bold tracking-tight text-balance xl:text-5xl">
          Your tutor for every chapter, out loud.
        </h2>
        <p className="mt-4 max-w-md text-lg text-white/80">Ceeq teaches until you understand, then checks you’ve got it.</p>
        <ul className="mt-10 space-y-5">
          {PROMISES.map((p) => (
            <li key={p.title} className="flex items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/15 ring-1 ring-white/20">
                <Icon name={p.icon} className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">{p.title}</span>
                <span className="block text-white/75">{p.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
