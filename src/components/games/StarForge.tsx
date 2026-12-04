"use client";
/** Star Forge: tap the star for stardust, then buy things that make stardust for you. */
import { Hand, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import {
  FORGE_BUILDINGS, FORGE_MILESTONES, FORGE_START, type ForgeBuildingId, forgeBuildingRate, forgeBuy, forgeBuyTap,
  forgeCost, forgeRate, forgeTap, forgeTapCost, forgeTapValue, forgeTick, formatNum, milestones,
} from "@/lib/games/idle";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useGameLoop, useSavedGame } from "./useSavedGame";

const GAME = gameById("forge")!;
const OFFLINE_MAX = 2 * 60 * 60; // earn for up to 2 hours away, at half speed

interface Pop {
  id: number;
  x: number;
  y: number;
  text: string;
}

export function StarForge() {
  const { report } = useBestScores();
  const [welcome, setWelcome] = useState("");
  const [s, setS, loaded, reset] = useSavedGame("hh:games:forge", FORGE_START, (saved, away) => {
    const secs = Math.min(OFFLINE_MAX, away) * 0.5;
    const gained = forgeRate(saved) * secs;
    if (gained >= 1 && away > 30) setWelcome(`While you were away, your fleet made ${formatNum(gained)} stardust.`);
    return forgeTick(saved, secs);
  });
  const [pops, setPops] = useState<Pop[]>([]);
  const [shooting, setShooting] = useState<{ top: number; until: number } | null>(null);
  const [bonusNote, setBonusNote] = useState("");
  const popId = useRef(0);

  useGameLoop((dt) => setS((x) => forgeTick(x, dt)), loaded);

  // Best = total stardust ever made.
  const totalRef = useRef(0);
  useEffect(() => {
    totalRef.current = s.total;
  }, [s.total]);
  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(() => totalRef.current >= 1 && report("forge", Math.floor(totalRef.current)), 5000);
    return () => clearInterval(t);
  }, [loaded, report]);

  // A shooting star flies by now and then: catch it for a bonus.
  useEffect(() => {
    if (!loaded) return;
    let t: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t = setTimeout(() => {
        setShooting({ top: 10 + Math.random() * 60, until: Date.now() + 9000 });
        schedule();
      }, 45000 + Math.random() * 60000);
    };
    schedule();
    return () => clearTimeout(t);
  }, [loaded]);
  useEffect(() => {
    if (!shooting) return;
    const t = setTimeout(() => setShooting(null), shooting.until - Date.now());
    return () => clearTimeout(t);
  }, [shooting]);

  const tap = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const value = forgeTapValue(s);
    setS((x) => forgeTap(x));
    const id = ++popId.current;
    setPops((p) => [...p.slice(-12), { id, x: e.clientX - rect.left, y: e.clientY - rect.top, text: `+${formatNum(value)}` }]);
    setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 900);
  };

  const catchStar = () => {
    const bonus = Math.max(25, forgeRate(s) * 60 + forgeTapValue(s) * 20);
    setS((x) => ({ ...x, dust: x.dust + bonus, total: x.total + bonus }));
    setBonusNote(`Shooting star caught! +${formatNum(bonus)} stardust`);
    setShooting(null);
    setTimeout(() => setBonusNote(""), 3500);
  };

  const rate = forgeRate(s);
  const tapCost = forgeTapCost(s.tapLevel);

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Stardust" value={formatNum(s.dust)} />
          <Stat label="Per second" value={formatNum(rate)} />
          <Stat label="Per tap" value={formatNum(forgeTapValue(s))} />
          <Stat label="All-time" value={formatNum(s.total)} />
        </>
      }
    >
      {(welcome || bonusNote) && (
        <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-sm text-blue-100">
          {bonusNote || welcome}
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
        <div className="notebook relative flex min-h-80 flex-col items-center justify-center overflow-hidden rounded-2xl border p-6">
          <button
            type="button"
            onPointerDown={tap}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setS((x) => forgeTap(x));
              }
            }}
            aria-label={`Tap the star for ${formatNum(forgeTapValue(s))} stardust`}
            className="relative size-52 touch-manipulation rounded-full transition active:scale-95 select-none sm:size-60"
          >
            <span aria-hidden className="absolute inset-0 animate-pulse rounded-full bg-[radial-gradient(circle,rgb(139_92_246/0.55),rgb(59_130_246/0.25)_45%,transparent_70%)]" />
            <svg aria-hidden viewBox="0 0 100 100" className="relative h-full w-full drop-shadow-[0_0_30px_rgb(167_139_250/0.8)]">
              <defs>
                <linearGradient id="forge-star" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#f5f3ff" />
                  <stop offset="0.5" stopColor="#c4b5fd" />
                  <stop offset="1" stopColor="#93c5fd" />
                </linearGradient>
              </defs>
              <path
                d="M50 6 L61 37 L94 38 L68 58 L77 90 L50 71 L23 90 L32 58 L6 38 L39 37 Z"
                fill="url(#forge-star)"
                stroke="#fff"
                strokeOpacity="0.6"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            {pops.map((p) => (
              <span
                key={p.id}
                aria-hidden
                className="pointer-events-none absolute animate-[float-up_0.9s_ease-out_forwards] text-lg font-semibold text-white"
                style={{ left: p.x, top: p.y }}
              >
                {p.text}
              </span>
            ))}
          </button>
          <p className="mt-4 flex items-center gap-1.5 text-sm text-ink-soft">
            <Hand aria-hidden size={16} /> Tap the star
          </p>
          {shooting && (
            <button
              type="button"
              onClick={catchStar}
              aria-label="Catch the shooting star for a bonus"
              className="absolute left-0 animate-[shoot_9s_linear_forwards] rounded-full p-2"
              style={{ top: `${shooting.top}%` }}
            >
              <Sparkles aria-hidden size={30} className="text-amber-300 drop-shadow-[0_0_10px_#fbbf24]" />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <ShopRow
            title="Stronger taps"
            detail={`Level ${s.tapLevel} · doubles stardust per tap`}
            cost={tapCost}
            dust={s.dust}
            onBuy={() => setS((x) => forgeBuyTap(x) ?? x)}
          />
          {FORGE_BUILDINGS.map((b, i) => {
            const owned = s.owned[b.id] ?? 0;
            const prevOwned = i === 0 ? 1 : (s.owned[FORGE_BUILDINGS[i - 1].id] ?? 0);
            if (!owned && !prevOwned && s.total < b.base / 2) return null;
            const next = FORGE_MILESTONES.find((m) => m > owned);
            const boost = 2 ** milestones(owned, FORGE_MILESTONES);
            return (
              <ShopRow
                key={b.id}
                title={b.name}
                count={owned}
                detail={`${formatNum(forgeBuildingRate(b.id, owned + 1) - forgeBuildingRate(b.id, owned))}/s each${boost > 1 ? ` · x${boost} boost` : ""}${next ? ` · x2 at ${next}` : ""}`}
                cost={forgeCost(b.id as ForgeBuildingId, owned)}
                dust={s.dust}
                onBuy={() => setS((x) => forgeBuy(x, b.id) ?? x)}
              />
            );
          })}
          <button
            className="btn btn-ghost mt-2 w-fit text-xs"
            onClick={() => {
              if (window.confirm("Start Star Forge over from zero?")) reset();
            }}
          >
            <RotateCcw aria-hidden size={14} /> Start over
          </button>
        </div>
      </div>
      <p className="text-center text-sm text-ink-soft">Progress saves on this device. Your fleet keeps working at half speed for up to 2 hours while you are away.</p>
    </GameFrame>
  );
}

function ShopRow({ title, detail, cost, dust, count, onBuy }: { title: string; detail: string; cost: number; dust: number; count?: number; onBuy: () => void }) {
  const can = dust >= cost;
  return (
    <button
      type="button"
      onClick={onBuy}
      disabled={!can}
      className="flex items-center gap-3 rounded-xl border border-white/10 bg-panel/70 px-4 py-3 text-left transition enabled:hover:border-blue-400/50 enabled:hover:bg-white/5 disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-white">{title}</span>
        <span className="block truncate text-xs text-ink-soft">{detail}</span>
      </span>
      <span className="text-right">
        <span className={`block text-sm font-semibold tabular-nums ${can ? "text-blue-200" : "text-ink-soft"}`}>{formatNum(cost)}</span>
        {count !== undefined && <span className="block text-xs text-ink-soft tabular-nums">owned {count}</span>}
      </span>
    </button>
  );
}
