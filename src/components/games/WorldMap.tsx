"use client";
/**
 * Zoomable world map for Pinpoint. Drag to move, scroll / pinch / buttons to
 * zoom, tap or click to drop a pin. Country outlines: public/games/world.txt
 * (Natural Earth, public domain), drawn in map units x = lon + 180, y = 90 - lat.
 */
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { fromMap, toMap } from "@/lib/games/geo";

let landText = "";
let landPromise: Promise<string> | null = null;
/** Starts downloading the map early (the game calls this when it opens). */
export const loadLand = () =>
  (landPromise ??= fetch("/games/world.txt")
    .then((r) => (r.ok ? r.text() : ""))
    .then((t) => (landText = t))
    .catch(() => {
      landPromise = null;
      return "";
    }));

interface View {
  x: number;
  y: number;
  /** Width of the visible part in map units (360 = whole world). */
  w: number;
}
const FULL: View = { x: 0, y: 0, w: 360 };
const RATIO = 0.5; // height / width of the map box (aspect-[2/1])
const MIN_W = 6;

function clamp(v: View): View {
  const w = Math.min(360, Math.max(MIN_W, v.w));
  const h = w * RATIO;
  return { w, x: Math.min(360 - w, Math.max(0, v.x)), y: Math.min(180 - h, Math.max(0, v.y)) };
}

/** Zoom by `f` (>1 = closer) keeping the map point under (px, py) (0..1 of the box) still. */
function zoomAt(v: View, f: number, px = 0.5, py = 0.5): View {
  const mx = v.x + px * v.w;
  const my = v.y + py * v.w * RATIO;
  const w = Math.min(360, Math.max(MIN_W, v.w / f));
  return clamp({ w, x: mx - px * w, y: my - py * w * RATIO });
}

/** A view that shows all the points with some room around them. */
function fit(points: Array<[number, number]>): View {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const pad = 8;
  const w = Math.max(30, Math.max(...xs) - Math.min(...xs) + pad * 2, (Math.max(...ys) - Math.min(...ys) + pad * 2) / RATIO);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return clamp({ w, x: cx - w / 2, y: cy - (w * RATIO) / 2 });
}

export function WorldMap({
  pin,
  answer,
  onPick,
  locked,
}: {
  /** The player's guess [lat, lon]. */
  pin: [number, number] | null;
  /** The real place, shown after guessing. */
  answer?: [number, number] | null;
  onPick: (latLon: [number, number]) => void;
  locked?: boolean;
}) {
  const [land, setLand] = useState(landText);
  const [view, setView] = useState<View>(FULL);
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ sx: number; sy: number; moved: boolean; multi: boolean } | null>(null);

  useEffect(() => {
    if (landText) return;
    let live = true;
    loadLand().then((d) => live && setLand(d));
    return () => {
      live = false;
    };
  }, []);

  // After a guess, zoom to show both pins. (The game remounts the map for each new round.)
  const fitKey = answer ? [...answer, ...(pin ?? [])].join(",") : "";
  const [fitted, setFitted] = useState("");
  if (fitKey && fitKey !== fitted) {
    setFitted(fitKey);
    const n = fitKey.split(",").map(Number);
    const pts: Array<[number, number]> = [toMap(n[0], n[1])];
    if (n.length === 4) pts.push(toMap(n[2], n[3]));
    setView(fit(pts));
  }

  // Scroll to zoom (non-passive so the page doesn't scroll instead).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.004);
      setView((v) => zoomAt(v, f, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const toLatLon = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const el = box.current;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const x = view.x + ((clientX - r.left) / r.width) * view.w;
      const y = view.y + ((clientY - r.top) / r.height) * view.w * RATIO;
      return fromMap(x, y);
    },
    [view],
  );

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { sx: e.clientX, sy: e.clientY, moved: false, multi: false };
    else if (gesture.current) gesture.current.multi = true;
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    const el = box.current;
    if (!prev || !el) return;
    const r = el.getBoundingClientRect();
    const g = gesture.current;
    if (pointers.current.size === 1) {
      if (g && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 6) g.moved = true;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g?.moved) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        setView((v) => clamp({ ...v, x: v.x - (dx / r.width) * v.w, y: v.y - (dy / r.height) * v.w * RATIO }));
      }
      return;
    }
    // Two fingers: zoom by how much their distance changed, around their middle.
    const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
    if (!other) return;
    const before = Math.hypot(prev.x - other.x, prev.y - other.y);
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before > 0) {
      const midX = ((e.clientX + other.x) / 2 - r.left) / r.width;
      const midY = ((e.clientY + other.y) / 2 - r.top) / r.height;
      setView((v) => zoomAt(v, after / before, midX, midY));
    }
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    const click = g && !g.moved && !g.multi && pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    if (click && !locked) {
      const ll = toLatLon(e.clientX, e.clientY);
      if (ll) onPick(ll);
    }
  };

  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = view.w * 0.1;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => setView((v) => clamp({ ...v, x: v.x - step })),
      ArrowRight: () => setView((v) => clamp({ ...v, x: v.x + step })),
      ArrowUp: () => setView((v) => clamp({ ...v, y: v.y - step })),
      ArrowDown: () => setView((v) => clamp({ ...v, y: v.y + step })),
      "+": () => setView((v) => zoomAt(v, 1.5)),
      "=": () => setView((v) => zoomAt(v, 1.5)),
      "-": () => setView((v) => zoomAt(v, 1 / 1.5)),
      Enter: () => !locked && onPick(fromMap(view.x + view.w / 2, view.y + (view.w * RATIO) / 2)),
    };
    const run = keys[e.key];
    if (run) {
      e.preventDefault();
      run();
    }
  };

  const h = view.w * RATIO;
  const unit = view.w / 360; // keeps markers the same size on screen at any zoom
  const g = pin ? toMap(pin[0], pin[1]) : null;
  const a = answer ? toMap(answer[0], answer[1]) : null;
  const zoomBtn = "inline-flex size-9 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-white backdrop-blur hover:bg-white/15";

  return (
    <div className="relative">
      <div
        ref={box}
        role="application"
        tabIndex={0}
        aria-label="World map. Drag to move, scroll or pinch to zoom, tap to drop your pin. Arrow keys move, plus and minus zoom, Enter drops a pin in the middle."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onKeyDown={onKey}
        className={`relative aspect-[2/1] w-full touch-none select-none overflow-hidden rounded-2xl border border-white/10 bg-[#070707] outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${locked ? "cursor-grab" : "cursor-crosshair"}`}
      >
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          {[30, 60, 90, 120, 150].map((y) => (
            <line key={`y${y}`} x1={0} x2={360} y1={y} y2={y} stroke="#ffffff" strokeOpacity={0.05} vectorEffect="non-scaling-stroke" />
          ))}
          {[30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((x) => (
            <line key={`x${x}`} x1={x} x2={x} y1={0} y2={180} stroke="#ffffff" strokeOpacity={0.05} vectorEffect="non-scaling-stroke" />
          ))}
          {land && <path d={land} fill="#262626" stroke="#6b6b6b" strokeWidth={0.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
          {g && a && (
            <line x1={g[0]} y1={g[1]} x2={a[0]} y2={a[1]} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
          )}
          {a && (
            <g>
              <circle cx={a[0]} cy={a[1]} r={9 * unit} fill="#ffffff" fillOpacity={0.15} />
              <circle cx={a[0]} cy={a[1]} r={4.5 * unit} fill="#ffffff" stroke="#000000" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              <circle cx={a[0]} cy={a[1]} r={1.6 * unit} fill="#000000" />
            </g>
          )}
          {g && <circle cx={g[0]} cy={g[1]} r={3.6 * unit} fill="#a3a3a3" stroke="#000000" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
        </svg>
        {!land && <p className="absolute inset-0 grid place-items-center text-sm text-ink-soft">Loading map…</p>}
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button type="button" className={zoomBtn} onClick={() => setView((v) => zoomAt(v, 1.6))} aria-label="Zoom in">
          <Plus aria-hidden size={16} />
        </button>
        <button type="button" className={zoomBtn} onClick={() => setView((v) => zoomAt(v, 1 / 1.6))} aria-label="Zoom out">
          <Minus aria-hidden size={16} />
        </button>
        <button type="button" className={zoomBtn} onClick={() => setView(FULL)} aria-label="Show the whole world">
          <RotateCcw aria-hidden size={15} />
        </button>
      </div>
    </div>
  );
}
