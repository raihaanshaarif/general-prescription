/**
 * Decorative clinical motifs: a heartbeat trace and a field of small plus
 * signs. Purely visual, so both are hidden from assistive technology.
 */

/** ECG-style trace. Colour comes from `currentColor`. */
export function PulseLine({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 600 80"
      fill="none"
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
    >
      <path
        d="M0 46h118l10-7 9 7h34l8-30 13 56 10-40 7 14h58l11-8 10 8h36l8-30 13 56 10-40 7 14h74l11-8 10 8h113"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Faint grid of medical plus signs for dark brand surfaces. */
export function CrossPattern({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Cpath d='M22 17v10M17 22h10' stroke='white' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E\")",
        backgroundSize: "44px 44px",
      }}
    />
  );
}

const AVATAR_TONES = [
  "bg-primary-100 text-primary-800",
  "bg-accent-100 text-accent-700",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-700",
  "bg-violet-100 text-violet-700",
  "bg-emerald-100 text-emerald-800",
];

/** Initials in a soft colour that stays the same for the same name. */
export function InitialsAvatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return (
    <span
      aria-hidden
      className={`inline-flex flex-shrink-0 items-center justify-center rounded-full font-semibold ${AVATAR_TONES[hash % AVATAR_TONES.length]}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.39) }}
    >
      {initials}
    </span>
  );
}
