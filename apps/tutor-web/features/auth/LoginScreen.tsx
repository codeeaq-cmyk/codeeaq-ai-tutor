"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CARD, Icon, Logo, PrimaryButton, SecondaryButton, Wordmark, type IconName } from "@/features/ui";
import { signInWithCode, signInWithGoogle, useAccount } from "@/lib/account";
import { USING_EMULATORS } from "@/lib/firebase";
import { normalisePhone } from "@/lib/phone";

const CODE_LENGTH = 6;

/**
 * Sign in with Google, or with a mobile number and its code. A student who
 * signs in by number is given a code with it, and nothing is sent by text.
 * `next` is where to go afterwards.
 */
export function LoginScreen({ next }: { next: string }) {
  const router = useRouter();
  const account = useAccount();
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [google, setGoogle] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const codeBox = useRef<HTMLInputElement>(null);

  const signedIn = account.status === "signed-in";
  useEffect(() => {
    if (signedIn) router.replace(next);
  }, [signedIn, next, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const phone = normalisePhone(number);
    if (!phone) return setError("Enter your 10-digit mobile number.");
    if (code.length !== CODE_LENGTH) return setError(`Enter your ${CODE_LENGTH}-digit code.`);
    setBusy(true);
    setError(null);
    try {
      await signInWithCode(phone, code);
      // Signed in: the effect above takes the student on.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      // Empty the box, so the next try starts clean instead of adding to the wrong digits.
      setCode("");
      setBusy(false);
      codeBox.current?.focus();
    }
  }

  async function onGoogle() {
    setGoogle({ busy: true, error: null });
    setError(null);
    try {
      // Signed in: the effect above takes the student on. Closed without signing in: nothing to say.
      if (!(await signInWithGoogle())) setGoogle({ busy: false, error: null });
    } catch (err) {
      setGoogle({ busy: false, error: err instanceof Error ? err.message : "Something went wrong. Please try again." });
    }
  }

  const field =
    "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-lg shadow-[inset_0_1px_2px_rgb(20_23_51/0.04)] outline-none transition-colors focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15";
  // A number typed with its own country code replaces the +91 shown in front.
  const ownCode = number.trim().startsWith("+");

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
          <form onSubmit={onSubmit} className={`mt-8 p-6 sm:p-8 lg:mt-0 ${CARD} shadow-lift`} noValidate>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Welcome back</h1>
            <p className="mt-1.5 text-muted">Sign in with Google, or with your mobile number and the code you were given.</p>

            <SecondaryButton onClick={() => void onGoogle()} disabled={google.busy || busy} aria-describedby={google.error ? "google-error" : undefined} className="mt-7 w-full text-base">
              <GoogleMark />
              {google.busy ? "Opening Google…" : "Continue with Google"}
            </SecondaryButton>
            {google.error && (
              <p id="google-error" role="alert" className="mt-2 text-sm font-medium text-(--ink-red)">
                {google.error}
              </p>
            )}

            <div className="mt-7 flex items-center gap-3 text-sm text-muted" aria-hidden>
              <span className="h-px flex-1 bg-line" />
              or use your number
              <span className="h-px flex-1 bg-line" />
            </div>

            <label htmlFor="phone" className="mt-5 mb-2 block text-sm font-semibold">Mobile number</label>
            <div className={`flex items-center gap-3 ${field}`}>
              {!ownCode && <span className="select-none border-r border-line pr-3 font-medium text-muted">+91</span>}
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="username"
                value={number}
                onChange={(e) => {
                  setNumber(e.target.value);
                  setError(null);
                }}
                placeholder="98765 43210"
                maxLength={20}
                className="plain-focus min-w-0 flex-1 bg-transparent tracking-wide placeholder:text-muted/50"
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>

            <label htmlFor="code" className="mt-5 mb-2 block text-sm font-semibold">Code</label>
            <input
              id="code"
              ref={codeBox}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH));
                setError(null);
              }}
              placeholder={"•".repeat(CODE_LENGTH)}
              className={`${field} plain-focus text-center text-2xl font-semibold tracking-[0.5em] tabular-nums placeholder:text-muted/40`}
              aria-invalid={!!error}
              aria-describedby={error ? "login-error" : "code-help"}
            />
            <p id="code-help" className="mt-2 text-sm text-muted">The {CODE_LENGTH}-digit code that came with your invitation.</p>

            <p id="login-error" role="alert" className="mt-2 min-h-5 text-sm font-medium text-(--ink-red)">
              {error}
            </p>
            <PrimaryButton type="submit" disabled={busy || !number.trim() || code.length !== CODE_LENGTH} className="mt-3 w-full text-lg">
              {busy ? "Signing in…" : "Sign in"}
              {!busy && <Icon name="send" className="h-5 w-5" />}
            </PrimaryButton>
            <p className="mt-5 flex items-start gap-2 text-sm text-muted">
              <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0" />
              Ceeq is by invitation for now. If you don’t have a code, ask the person who invited you.
            </p>

            {USING_EMULATORS && (
              <p className="mt-5 rounded-xl border border-dashed border-line bg-surface-2 px-4 py-3 text-sm text-muted">
                Running locally, where any number works: the first code you use with a number becomes its code. Google opens a test window where you can make up an account.
              </p>
            )}
          </form>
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
