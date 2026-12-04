"use client";
/** Galaxy Tycoon: run space businesses, buy more of them and hire managers to run them for you. */
import { Briefcase, Car, CircleDollarSign, Factory, Palmtree, Pickaxe, RotateCcw, Sprout, Wrench, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import {
  type BizId, bizCost, bizRevenue, bizSeconds, formatNum, TYCOON_BIZ, TYCOON_MILESTONES, TYCOON_START, tycoonBuy,
  tycoonHire, tycoonIncome, tycoonMaxBuy, tycoonStart, tycoonTick,
} from "@/lib/games/idle";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useGameLoop, useSavedGame } from "./useSavedGame";

const GAME = gameById("tycoon")!;
const OFFLINE_MAX = 2 * 60 * 60;
const ICONS: Record<BizId, LucideIcon> = {
  cart: CircleDollarSign, taxi: Car, repair: Wrench, farm: Sprout, mine: Pickaxe, rocket: Factory, resort: Palmtree,
};
type BuyMode = 1 | 10 | "max";

export function GalaxyTycoon() {
  const { report } = useBestScores();
  const [welcome, setWelcome] = useState("");
  const [s, setS, loaded, reset] = useSavedGame("hh:games:tycoon", TYCOON_START, (saved, away) => {
    const secs = Math.min(OFFLINE_MAX, away);
    const gained = tycoonIncome(saved) * secs;
    if (gained >= 1 && away > 30) setWelcome(`Your managers earned $${formatNum(gained)} while you were away.`);
    return { ...saved, cash: saved.cash + gained, total: saved.total + gained };
  });
  const [mode, setMode] = useState<BuyMode>(1);

  useGameLoop((dt) => setS((x) => tycoonTick(x, dt)), loaded);

  const totalRef = useRef(0);
  useEffect(() => {
    totalRef.current = s.total;
  }, [s.total]);
  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(() => totalRef.current >= 1 && report("tycoon", Math.floor(totalRef.current)), 5000);
    return () => clearInterval(t);
  }, [loaded, report]);

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Cash" value={`$${formatNum(s.cash)}`} />
          <Stat label="Managed income" value={`$${formatNum(tycoonIncome(s))}/s`} />
          <Stat label="All-time" value={`$${formatNum(s.total)}`} />
          <div className="ml-auto flex gap-1" role="group" aria-label="How many to buy">
            {([1, 10, "max"] as BuyMode[]).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`btn min-h-10 px-3 ${mode === m ? "btn-chalk ring-1 ring-chalk" : "btn-ghost"}`}
              >
                {m === "max" ? "Max" : `x${m}`}
              </button>
            ))}
          </div>
        </>
      }
    >
      {welcome && (
        <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-sm text-blue-100">{welcome}</p>
      )}
      <ul className="flex flex-col gap-2">
        {TYCOON_BIZ.map((b, i) => {
          const st = s.biz[b.id];
          const owned = st?.owned ?? 0;
          const prevOwned = i === 0 ? 1 : (s.biz[TYCOON_BIZ[i - 1].id]?.owned ?? 0);
          if (!owned && !prevOwned) return null;
          const count = mode === "max" ? Math.max(1, tycoonMaxBuy(s, b.id)) : mode;
          const cost = bizCost(b.id, owned, count);
          const secs = bizSeconds(b.id, Math.max(1, owned));
          const fast = secs < 0.35;
          const next = TYCOON_MILESTONES.find((m) => m > owned);
          const Icon = ICONS[b.id];
          const busy = st?.running || st?.manager;
          return (
            <li key={b.id} className="index-card flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 p-3 sm:flex-nowrap sm:p-4">
              <button
                type="button"
                disabled={!owned || busy}
                onClick={() => setS((x) => tycoonStart(x, b.id))}
                aria-label={owned ? `Run ${b.name}` : `${b.name}, not owned yet`}
                className="relative flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-black/40 transition enabled:hover:scale-105 enabled:active:scale-95 disabled:cursor-default disabled:from-violet-900 disabled:to-blue-900"
              >
                <Icon aria-hidden size={24} strokeWidth={1.75} />
                {owned > 0 && (
                  <span className="absolute -right-1.5 -bottom-1.5 rounded-full bg-white px-1.5 text-[11px] font-semibold text-paper tabular-nums">{owned}</span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-white">{b.name}</span>
                  <span className="text-sm text-blue-200 tabular-nums">${formatNum(bizRevenue(b.id, Math.max(1, owned)))}</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
                  <div
                    className={`h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 ${fast && busy ? "animate-pulse" : ""}`}
                    style={{ width: `${fast && busy ? 100 : (st?.progress ?? 0) * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {secs < 1 ? `${secs.toFixed(2)} s` : `${formatNum(secs)} s`} per job
                  {next ? ` · twice as fast at ${next}` : ""}
                  {owned > 0 && !busy ? " · tap the icon to run" : ""}
                </p>
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  className="btn btn-chalk flex-1 flex-col gap-0 px-3 py-1 sm:flex-none"
                  disabled={s.cash < cost}
                  onClick={() => setS((x) => tycoonBuy(x, b.id, count) ?? x)}
                >
                  <span className="text-xs">Buy x{count}</span>
                  <span className="text-xs text-blue-200 tabular-nums">${formatNum(cost)}</span>
                </button>
                {owned > 0 && !st?.manager && (
                  <button
                    type="button"
                    className="btn btn-ghost flex-1 flex-col gap-0 px-3 py-1 sm:flex-none"
                    disabled={s.cash < b.manager}
                    onClick={() => setS((x) => tycoonHire(x, b.id) ?? x)}
                  >
                    <span className="flex items-center gap-1 text-xs"><Briefcase aria-hidden size={12} /> Manager</span>
                    <span className="text-xs text-ink-soft tabular-nums">${formatNum(b.manager)}</span>
                  </button>
                )}
                {st?.manager && <span className="badge badge-quiet self-center">Managed</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">Tap a business to do a job. Managers keep them running, even for 2 hours while you are away.</p>
        <button
          className="btn btn-ghost text-xs"
          onClick={() => {
            if (window.confirm("Start Galaxy Tycoon over from zero?")) reset();
          }}
        >
          <RotateCcw aria-hidden size={14} /> Start over
        </button>
      </div>
    </GameFrame>
  );
}
