/**
 * The site mark: an "H" drawn as a star constellation on a violet-to-magenta
 * tile, with a small sparkle. The same drawing is the browser-tab icon
 * (src/app/icon.svg).
 */
import { useId } from "react";

export function Logo({ size = 28 }: { size?: number }) {
  const id = useId();
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className="shrink-0">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.3" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id}-bg)`} />
      <rect width="32" height="32" rx="8" fill={`url(#${id}-glow)`} />
      {/* Constellation lines */}
      <path d="M10 8v16M22 8v16M10 16h12" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
      {/* Stars */}
      <g fill="#fff">
        <circle cx="10" cy="8" r="2.1" />
        <circle cx="10" cy="24" r="1.6" />
        <circle cx="10" cy="16" r="1.5" />
        <circle cx="22" cy="16" r="1.5" />
        <circle cx="22" cy="8" r="1.6" />
        <circle cx="22" cy="24" r="2.1" />
        {/* Sparkle */}
        <path d="M26.5 3.2l.75 1.95 1.95.75-1.95.75-.75 1.95-.75-1.95-1.95-.75 1.95-.75z" />
      </g>
    </svg>
  );
}
