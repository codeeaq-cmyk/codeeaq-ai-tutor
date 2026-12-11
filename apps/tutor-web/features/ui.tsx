import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LOGO_SRC } from "@/lib/brand";

/** The Ceeq logo, as a small square mark. Beside the name it needs no words of its own. */
export function Logo({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    // A small local picture, shown as it is: next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={LOGO_SRC} alt="" width={size} height={size} className={`shrink-0 rounded-md object-contain ${className}`} style={{ width: size, height: size }} />
  );
}

export function Wordmark({ href = "/learn" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-lg text-lg font-bold tracking-tight" aria-label="Ceeq home">
      <Logo size={30} />
      ceeq
    </Link>
  );
}

/** The look of the main thing to do on a screen; also for links that act as buttons. */
export const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-accent-fg shadow-accent transition duration-200 hover:bg-accent-strong active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none";
/** The look of a second choice beside it. */
export const SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold text-fg shadow-card transition duration-200 hover:border-accent/40 hover:bg-accent-soft active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";
/** A white card on the page. */
export const CARD = "rounded-2xl border border-line bg-surface shadow-card";

export function Chip({
  selected,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`min-h-11 rounded-xl border px-4 py-2 text-[15px] font-semibold transition duration-200 active:scale-[0.97] ${
        selected
          ? "border-accent bg-accent text-accent-fg shadow-accent"
          : "border-line bg-surface text-fg shadow-card hover:border-accent/40 hover:bg-accent-soft"
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`${PRIMARY} ${className}`} {...props} />;
}

export function SecondaryButton({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`${SECONDARY} ${className}`} {...props} />;
}

export function ProgressRing({ value, size = 28 }: { value: number; size?: number }) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={3} />
      {value > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={value >= 1 ? "var(--ink-green)" : "var(--accent)"}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={`${c * value} ${c}`}
        />
      )}
    </svg>
  );
}

export type IconName =
  | "back"
  | "mic"
  | "mic-off"
  | "send"
  | "chevron"
  | "check"
  | "stop"
  | "pause"
  | "play"
  | "user"
  | "transcript"
  | "camera"
  | "book"
  | "pencil"
  | "exam"
  | "clock"
  | "flag"
  | "print"
  | "close"
  | "plus"
  | "eye"
  | "grid"
  | "refresh"
  | "paper"
  | "sparkle"
  | "calculator"
  | "flask"
  | "globe"
  | "language"
  | "atom"
  | "leaf"
  | "chart"
  | "laptop"
  | "landmark"
  | "trophy"
  | "target"
  | "bulb"
  | "logout"
  | "settings"
  | "lock"
  | "minus";

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    back: <path d="M15 18l-6-6 6-6" />,
    book: (
      <>
        <path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5z" />
        <path d="M4 19.5A2.5 2.5 0 006.5 22H20v-5" />
      </>
    ),
    pencil: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
      </>
    ),
    exam: (
      <>
        <rect x="8" y="2" width="8" height="4" rx="1" />
        <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
        <path d="M9 14l2 2 4-4" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    flag: <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" />,
    print: (
      <>
        <path d="M6 9V2h12v7" />
        <rect x="6" y="14" width="12" height="8" rx="1" />
        <path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" />
      </>
    ),
    close: <path d="M18 6L6 18M6 6l12 12" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    refresh: (
      <>
        <path d="M21 12a9 9 0 11-2.6-6.4L21 8" />
        <path d="M21 3v5h-5" />
      </>
    ),
    paper: (
      <>
        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </>
    ),
    sparkle: <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />,
    chevron: <path d="M9 18l6-6-6-6" />,
    calculator: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="2.5" />
        <path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v3M8 18h.01M12 18h.01" />
      </>
    ),
    flask: (
      <>
        <path d="M9 3h6M10 3v6L4.6 18.4A1.8 1.8 0 006.2 21h11.6a1.8 1.8 0 001.6-2.6L14 9V3" />
        <path d="M7 15h10" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
      </>
    ),
    language: (
      <>
        <path d="M4 5h9M8.5 3v2M6 5c.5 3.5 2.5 6 6 7.5M11 5c-.5 3.5-2.8 6.3-6.5 8" />
        <path d="M12.5 21l4-9 4 9M14 18h5" />
      </>
    ),
    atom: (
      <>
        <circle cx="12" cy="12" r="1.5" />
        <ellipse cx="12" cy="12" rx="10" ry="4" />
        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
      </>
    ),
    leaf: (
      <>
        <path d="M11 20A7 7 0 014 13c0-6 6-9 16-10-1 10-4 16-10 16" />
        <path d="M4 21c3-6 7-9 11-11" />
      </>
    ),
    chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
    laptop: (
      <>
        <rect x="4" y="4" width="16" height="11" rx="1.5" />
        <path d="M2 19h20M9 8l-2 2.5L9 13M15 8l2 2.5-2 2.5" />
      </>
    ),
    landmark: <path d="M3 21h18M5 21V11M9.5 21V11M14.5 21V11M19 21V11M2 11h20L12 3z" />,
    trophy: (
      <>
        <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0z" />
        <path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
      </>
    ),
    bulb: (
      <>
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" />
      </>
    ),
    logout: <path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l-5-5 5-5M5 12h11" />,
    settings: (
      <>
        <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="10" cy="17" r="2" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 018 0v4" />
      </>
    ),
    check: <path d="M20 6L9 17l-5-5" />,
    send: <path d="M5 12h14M13 6l6 6-6 6" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    pause: <path d="M9 5v14M15 5v14" />,
    play: <path d="M8 5l11 7-11 7z" />,
    transcript: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 10h6M7 14h10" />
      </>
    ),
    camera: (
      <>
        <rect x="2" y="6" width="14" height="12" rx="2" />
        <path d="M16 10l6-3v10l-6-3z" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0116 0" />
      </>
    ),
    mic: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0014 0M12 18v3" />
      </>
    ),
    "mic-off": (
      <>
        <path d="M15 9.3V6a3 3 0 00-5.7-1.3M9 9v2a3 3 0 004.8 2.4M19 11a7 7 0 01-1.2 3.9M5 11a7 7 0 0010.5 6M12 18v3M3 3l18 18" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {paths[name]}
    </svg>
  );
}

/** A picture and a colour for a subject, guessed from its name. */
export function subjectLook(name: string): { icon: IconName; tint: string } {
  const n = name.toLowerCase();
  const pick = (icon: IconName, tint: string) => ({ icon, tint });
  if (/math|algebra|geometry|statistic|calcul/.test(n)) return pick("calculator", "#4f46e5");
  if (/physics/.test(n)) return pick("atom", "#0369a1");
  if (/chemistry/.test(n)) return pick("flask", "#7c3aed");
  if (/bio|botany|zoology|life/.test(n)) return pick("leaf", "#15803d");
  if (/social|history|civics|political|geography|sociology/.test(n)) return pick("globe", "#c2410c");
  if (/science|evs|environment/.test(n)) return pick("flask", "#0f766e");
  if (/econom|business|account|commerce/.test(n)) return pick("chart", "#b45309");
  if (/computer|informatic|coding|technology|\bit\b/.test(n)) return pick("laptop", "#0e7490");
  if (/english|hindi|sanskrit|tamil|telugu|kannada|malayalam|marathi|bengali|urdu|french|german|language|literature|grammar/.test(n))
    return pick("language", "#be185d");
  if (/law|legal|psychology|philosophy/.test(n)) return pick("landmark", "#475569");
  return pick("book", "#4f46e5");
}
