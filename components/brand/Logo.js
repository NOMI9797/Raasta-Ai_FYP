// The Raasta-AI mark: a path ("raasta") from a start point to a goal, on the brand indigo.
// One component for every place the brand appears (sidebar, landing header and footer, sign in, apply form).
export function LogoMark({ size = 32, className = "" }) {
  const id = "raasta-logo-gradient";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`flex-shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M9.5 22.5c0-5 6.5-3.5 6.5-8s4-5 6.5-5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="9.5" cy="22.5" r="2.6" fill="#fff" />
      <circle cx="22.5" cy="9.5" r="3.2" fill="#fff" />
      <circle cx="22.5" cy="9.5" r="1.3" fill="#7C3AED" />
    </svg>
  );
}

// Mark plus the word mark. `tagline` adds a small line under the name; `onDark` for a dark background (the sidebar).
export default function Logo({ size = 32, showName = true, tagline = null, className = "", nameClassName = "", onDark = false }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      {showName && (
        <span className="flex flex-col leading-tight">
          <span className={`font-bold tracking-tight ${onDark ? "text-white" : "text-base-content"} ${nameClassName || "text-lg"}`}>
            Raasta <span className={onDark ? "text-indigo-300" : "text-primary"}>AI</span>
          </span>
          {tagline && <span className={`text-[11px] font-medium ${onDark ? "text-white/60" : "text-base-content/60"}`}>{tagline}</span>}
        </span>
      )}
    </span>
  );
}
