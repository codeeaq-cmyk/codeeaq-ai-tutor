import { useId } from "react";
import type { Tutor } from "@codeeaq/shared-types";
import { LOGO_SRC } from "@/lib/brand";

// Each tutor's face: simple flat portraits drawn for Ceeq, in a 64 by 64 box.
// Ceeq itself is the app's logo.

const INK = "#1f2340";
const CHEEK = "#f59e8b";

/** The colour behind each tutor, also used for their card. */
export const TUTOR_TINT: Record<string, string> = {
  ceeq: "#e0e7ff",
  meera: "#d1fae5",
  kabir: "#ffedd5",
  anaya: "#ede9fe",
  vikram: "#dbeafe",
  bolt: "#fef3c7",
};

function Face({ skin, eyes = 29 }: { skin: string; eyes?: number }) {
  return (
    <>
      <circle cx="20.5" cy="30" r="2.6" fill={skin} />
      <circle cx="43.5" cy="30" r="2.6" fill={skin} />
      <ellipse cx="32" cy="29" rx="11.5" ry="12.5" fill={skin} />
      <circle cx="27.5" cy={eyes} r="1.5" fill={INK} />
      <circle cx="36.5" cy={eyes} r="1.5" fill={INK} />
      <circle cx="25" cy="33.5" r="2" fill={CHEEK} opacity="0.45" />
      <circle cx="39" cy="33.5" r="2" fill={CHEEK} opacity="0.45" />
      <path d="M28.5 34.5 Q32 37.5 35.5 34.5" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </>
  );
}

function Body({ shirt, skin }: { shirt: string; skin: string }) {
  return (
    <>
      <rect x="28" y="38" width="8" height="8" rx="3" fill={skin} />
      <path d="M11 64 C11 51 20 45.5 32 45.5 C44 45.5 53 51 53 64 Z" fill={shirt} />
    </>
  );
}

function Meera() {
  const skin = "#e3a87a";
  return (
    <>
      {/* Long hair behind, a parting in front, and small gold earrings. */}
      <path d="M19 30 C17 13 47 13 45 30 L46.5 47 C42 50 22 50 17.5 47 Z" fill="#2b1d18" />
      <Body shirt="#14b8a6" skin={skin} />
      <Face skin={skin} />
      <path d="M20.5 27 C21 16 43 16 43.5 27 C40 21.5 35 20.5 32 20 C29 20.5 24 21.5 20.5 27 Z" fill="#2b1d18" />
      <circle cx="20.5" cy="34" r="1.3" fill="#f5b83d" />
      <circle cx="43.5" cy="34" r="1.3" fill="#f5b83d" />
    </>
  );
}

function Kabir() {
  const skin = "#c68642";
  return (
    <>
      <Body shirt="#f97316" skin={skin} />
      <path d="M26 45.5 L32 52 L38 45.5" fill="#fff7ed" />
      <Face skin={skin} />
      {/* Short curly hair. */}
      <path d="M20 26.5 C19.5 15 44.5 15 44 26.5 C42 21 37 19.5 32 19.5 C27 19.5 22 21 20 26.5 Z" fill="#1c1917" />
      {[22.5, 27, 32, 37, 41.5].map((x, i) => (
        <circle key={x} cx={x} cy={i % 2 ? 16.5 : 18} r="3.4" fill="#1c1917" />
      ))}
    </>
  );
}

function Anaya() {
  const skin = "#b9784a";
  return (
    <>
      {/* Long hair to one side, with a flower clip. */}
      <path d="M19 31 C16 12 48 12 45 31 L47 50 C42 53 34 50 33 46 L19 46 Z" fill="#3b2418" />
      <Body shirt="#8b5cf6" skin={skin} />
      <Face skin={skin} />
      <path d="M20.5 28 C20 15 44 14.5 43.5 25 C38 25 30 22 27 18.5 C25 22 23 25 20.5 28 Z" fill="#3b2418" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={40 + 2.3 * Math.cos((a * Math.PI) / 180)} cy={18 + 2.3 * Math.sin((a * Math.PI) / 180)} r="1.7" fill="#f472b6" />
      ))}
      <circle cx="40" cy="18" r="1.1" fill="#fde047" />
    </>
  );
}

function Vikram() {
  const skin = "#d49a6a";
  return (
    <>
      <Body shirt="#1e3a8a" skin={skin} />
      <path d="M26.5 45.8 L32 50.5 L37.5 45.8 L35 45.5 L32 48 L29 45.5 Z" fill="#ffffff" />
      <Face skin={skin} />
      {/* Neat hair with a side parting, and glasses. */}
      <path d="M20 27 C19 15 45 14 44 27 C43 22 41 20.5 38 20 L27 20.5 C24 21 21.5 23 20 27 Z" fill="#292524" />
      <path d="M27 20.5 C30 18 36 17.5 38 20" stroke="#57534e" strokeWidth="0.8" fill="none" />
      <g fill="none" stroke={INK} strokeWidth="1.3">
        <rect x="23.2" y="25.8" width="8" height="6.2" rx="2.6" />
        <rect x="32.8" y="25.8" width="8" height="6.2" rx="2.6" />
        <path d="M31.2 28.4 H32.8" />
      </g>
    </>
  );
}

function Bolt() {
  return (
    <>
      {/* A friendly robot: antenna, a screen for a face, and bolts for ears. */}
      <path d="M12 64 C12 52 20 47 32 47 C44 47 52 52 52 64 Z" fill="#94a3b8" />
      <rect x="27" y="40" width="10" height="8" rx="2" fill="#64748b" />
      <line x1="32" y1="14" x2="32" y2="8.5" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="7.5" r="2.8" fill="#f59e0b" />
      <rect x="15.5" y="25" width="4" height="9" rx="1.6" fill="#64748b" />
      <rect x="44.5" y="25" width="4" height="9" rx="1.6" fill="#64748b" />
      <rect x="18" y="14" width="28" height="27" rx="8" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" />
      <rect x="21.5" y="18" width="21" height="17" rx="5" fill="#1e293b" />
      <circle cx="27.5" cy="25" r="2.2" fill="#67e8f9" />
      <circle cx="36.5" cy="25" r="2.2" fill="#67e8f9" />
      <path d="M28 30 Q32 33 36 30" stroke="#67e8f9" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <circle cx="26" cy="54" r="1.6" fill="#f8fafc" />
      <circle cx="32" cy="54" r="1.6" fill="#22c55e" />
      <circle cx="38" cy="54" r="1.6" fill="#f8fafc" />
    </>
  );
}

const PORTRAITS: Record<string, () => React.ReactElement> = { meera: Meera, kabir: Kabir, anaya: Anaya, vikram: Vikram, bolt: Bolt };

/** A tutor's face in a circle, `size` pixels across. Decorative: say the tutor's name beside it. */
export function TutorFace({ tutor, size = 48, className = "" }: { tutor: Tutor; size?: number; className?: string }) {
  const clip = useId();
  const Portrait = PORTRAITS[tutor.id];
  if (!Portrait) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={LOGO_SRC} alt="" width={size} height={size} className={`shrink-0 rounded-full object-cover ${className}`} aria-hidden />
    );
  }
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <clipPath id={clip}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={TUTOR_TINT[tutor.id]} />
        <g transform="translate(32 36) scale(1.12) translate(-32 -36)">
          <Portrait />
        </g>
      </g>
    </svg>
  );
}
