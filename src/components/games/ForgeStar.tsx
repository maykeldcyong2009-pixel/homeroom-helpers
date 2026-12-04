"use client";
/**
 * The big tappable star in Star Forge, drawn in the same style as the
 * sparkle stars in the site's background: a glowing white four-point star
 * with curved sides, a softer diagonal star behind it, and slowly turning
 * orbit rings. One small sparkle orbits for every kind of building you own.
 *
 * It leans toward the pointer, and every tap sends out a shockwave ring and
 * a few sparks. During a bonus (Supernova / Star Shower) the orbits speed up
 * and the glow turns warm.
 */
import { useRef, useState } from "react";

/** A four-point sparkle with curved (concave) sides, centred on 0,0. */
const sparkle = (r: number, waist: number) =>
  `M0 ${-r} C ${waist} ${-waist} ${waist} ${-waist} ${r} 0 C ${waist} ${waist} ${waist} ${waist} 0 ${r} C ${-waist} ${waist} ${-waist} ${waist} ${-r} 0 C ${-waist} ${-waist} ${-waist} ${-waist} 0 ${-r} Z`;

interface Burst {
  id: number;
  sparks: Array<{ dx: number; dy: number }>;
}

export function ForgeStar({ orbiters, boosted }: { orbiters: number; boosted: boolean }) {
  const tilt = useRef<HTMLDivElement>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const id = useRef(0);

  const onMove = (e: React.PointerEvent) => {
    const el = tilt.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 18).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 18).toFixed(2)}deg`);
  };
  const onLeave = () => {
    tilt.current?.style.setProperty("--rx", "0deg");
    tilt.current?.style.setProperty("--ry", "0deg");
  };
  const onDown = () => {
    const n = ++id.current;
    const sparks = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.6;
      const d = 70 + Math.random() * 50;
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d };
    });
    setBursts((b) => [...b.slice(-5), { id: n, sparks }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== n)), 700);
  };

  const glow = boosted ? "#fde68a" : "#ffffff";
  const count = Math.max(0, Math.min(12, orbiters));

  return (
    <div
      ref={tilt}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerDown={onDown}
      className="pointer-events-auto relative size-full touch-manipulation select-none [-webkit-touch-callout:none] [--rx:0deg] [--ry:0deg]"
      style={{ perspective: "700px" }}
    >
      {/* Soft halo that breathes */}
      <span
        aria-hidden
        className="absolute inset-[6%] rounded-full motion-safe:animate-[breathe_3.2s_ease-in-out_infinite]"
        style={{ background: `radial-gradient(circle, ${boosted ? "rgb(253 230 138 / 0.45)" : "rgb(255 255 255 / 0.32)"}, rgb(255 255 255 / 0.06) 45%, transparent 70%)` }}
      />

      <div className="relative size-full transition-transform duration-200 ease-out" style={{ transform: "rotateX(var(--rx)) rotateY(var(--ry))" }}>
        <svg aria-hidden viewBox="-100 -100 200 200" className="size-full overflow-visible">
          <defs>
            <radialGradient id="fs-core" cx="0" cy="0" r="90" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.35" stopColor={boosted ? "#fff7d6" : "#f4f4f4"} />
              <stop offset="1" stopColor={boosted ? "#d9b45a" : "#9a9a9a"} />
            </radialGradient>
            <filter id="fs-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>

          {/* Orbit rings with orbiting sparkles (one per kind of building you own) */}
          <g className={`origin-center ${boosted ? "motion-safe:animate-[spin_8s_linear_infinite]" : "motion-safe:animate-[spin_40s_linear_infinite]"}`} style={{ transformBox: "fill-box" }}>
            <circle r="86" fill="none" stroke="#fff" strokeOpacity="0.16" strokeDasharray="1.5 7" strokeLinecap="round" />
            {Array.from({ length: count }, (_, i) => {
              const a = (i / count) * Math.PI * 2;
              return <path key={i} d={sparkle(4.5, 0.8)} fill="#fff" fillOpacity="0.85" transform={`translate(${(Math.cos(a) * 86).toFixed(1)} ${(Math.sin(a) * 86).toFixed(1)})`} />;
            })}
          </g>
          <g className={`origin-center ${boosted ? "motion-safe:animate-[spin_6s_linear_infinite_reverse]" : "motion-safe:animate-[spin_28s_linear_infinite_reverse]"}`} style={{ transformBox: "fill-box" }}>
            <circle r="68" fill="none" stroke="#fff" strokeOpacity="0.1" />
            <circle cx="68" cy="0" r="2" fill="#fff" fillOpacity="0.7" />
            <circle cx="-48" cy="48" r="1.4" fill="#fff" fillOpacity="0.5" />
          </g>

          {/* Glow behind the star */}
          <path d={sparkle(78, 9)} fill={glow} fillOpacity="0.55" filter="url(#fs-blur)" />
          {/* Softer diagonal star behind */}
          <path d={sparkle(52, 7)} transform="rotate(45)" fill="#fff" fillOpacity="0.35" />
          {/* The main star */}
          <path d={sparkle(80, 9)} fill="url(#fs-core)" stroke="#fff" strokeOpacity="0.7" strokeWidth="0.8" />
          {/* Bright core and a shine */}
          <circle r="13" fill="#fff" filter="url(#fs-blur)" />
          <circle r="6" fill="#fff" />
          <path d="M-3 -52 C -1 -30 -1 -22 -6 -14" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </div>

      {/* Tap effects: a shockwave ring and sparks */}
      {bursts.map((b) => (
        <span key={b.id} aria-hidden className="pointer-events-none absolute inset-0">
          <span className="absolute inset-[30%] rounded-full border-2 border-white/70 motion-safe:animate-[ring_0.6s_ease-out_forwards]" />
          {b.sparks.map((p, i) => (
            <span
              key={i}
              className="absolute top-1/2 left-1/2 size-1.5 rounded-full bg-white shadow-[0_0_8px_#fff] motion-safe:animate-[spark_0.6s_ease-out_forwards]"
              style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px` } as React.CSSProperties}
            />
          ))}
        </span>
      ))}
    </div>
  );
}
