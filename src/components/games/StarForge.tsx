"use client";
/**
 * Star Forge: tap the star for stardust, build things that make it for you,
 * buy upgrades, earn achievements, catch shooting stars and rebirth for
 * Nebula Shards. Rules live in src/lib/games/forge.ts.
 */
import { Award, BarChart3, Hand, Lock, Newspaper, RotateCcw, Sparkle, Sparkles, Store, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import {
  ACHIEVEMENTS, achievementBonus, allTime, applyStarBonus, availableUpgrades, checkAchievements, exportSave, FORGE_BUILDINGS,
  FORGE_START, type ForgeBuildingId, forgeBuildingRate, forgeBuy, forgeBuyPerk, forgeBuyTap, forgeBuyUpgrade, forgeCost,
  forgeRate, forgeRebirth, forgeSell, forgeSellValue, type ForgeState, forgeTap, forgeTapCost, forgeTapValue, forgeTick,
  importSave, newsFor, nextStarDelay, offlineEarnings, pendingShards, PERKS, rollStarBonus, shardBonus, shardsAvailable,
} from "@/lib/games/forge";
import { formatNum } from "@/lib/games/idle";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useGameLoop, useSavedGame } from "./useSavedGame";

const GAME = gameById("forge")!;
type Tab = "store" | "achievements" | "rebirth" | "stats";
type Qty = 1 | 10 | 100;

interface Pop {
  id: number;
  x: number;
  y: number;
  text: string;
}

export function StarForge() {
  const { report } = useBestScores();
  const [toasts, setToasts] = useState<Array<{ id: number; text: string }>>([]);
  const toastId = useRef(0);
  const toast = (text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  };
  const welcome = useRef("");
  const [s, setS, loaded, reset] = useSavedGame("hh:games:forge", FORGE_START, (saved, away) => {
    const st: ForgeState = { ...saved, started: saved.started || Date.now() };
    const off = offlineEarnings(st, away);
    if (off.gained >= 1 && away > 30) welcome.current = `While you were away, your fleet made ${formatNum(off.gained)} stardust.`;
    return forgeTick(st, off.seconds);
  });
  const ref = useRef(s);
  useEffect(() => {
    ref.current = s;
  }, [s]);
  useEffect(() => {
    if (loaded && welcome.current) {
      const text = welcome.current;
      welcome.current = "";
      const id = ++toastId.current;
       
      setToasts((t) => [...t, { id, text }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
    }
  }, [loaded]);

  const [tab, setTab] = useState<Tab>("store");
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [qty, setQty] = useState<Qty>(1);
  const [pops, setPops] = useState<Pop[]>([]);
  const [shooting, setShooting] = useState<{ top: number; key: number } | null>(null);
  const [news, setNews] = useState("Welcome to Star Forge.");
  const [now, setNow] = useState(0);
  const popId = useRef(0);

  useGameLoop((dt) => {
    const t = Date.now();
    setNow(t);
    setS((x) => forgeTick(x, dt, t));
  }, loaded);

  // Achievements (checked once a second) and best score.
  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(() => {
      const { earned } = checkAchievements(ref.current);
      if (earned.length) {
        setS((x) => checkAchievements(x).state);
        earned.slice(0, 3).forEach((a) => toast(`Achievement: ${a.name}`));
        if (earned.length > 3) toast(`+${earned.length - 3} more achievements`);
      }
    }, 1000);
    const b = setInterval(() => allTime(ref.current) >= 1 && report("forge", Math.floor(allTime(ref.current))), 5000);
    return () => {
      clearInterval(t);
      clearInterval(b);
    };
  }, [loaded, report, setS]);

  // News ticker.
  useEffect(() => {
    if (!loaded) return;
     
    setNews(newsFor(ref.current));
    const t = setInterval(() => setNews(newsFor(ref.current)), 9000);
    return () => clearInterval(t);
  }, [loaded]);

  // Shooting stars.
  useEffect(() => {
    if (!loaded) return;
    let t: ReturnType<typeof setTimeout>;
    let hide: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t = setTimeout(() => {
        const key = Date.now();
        setShooting({ top: 8 + Math.random() * 62, key });
        hide = setTimeout(() => setShooting((c) => (c?.key === key ? null : c)), 9000);
        schedule();
      }, nextStarDelay(ref.current) * 1000);
    };
    schedule();
    return () => {
      clearTimeout(t);
      clearTimeout(hide);
    };
  }, [loaded]);

  const tap = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const t = Date.now();
    const value = forgeTapValue(s, t);
    setS((x) => forgeTap(x, t));
    const id = ++popId.current;
    setPops((p) => [...p.slice(-12), { id, x: e.clientX - rect.left, y: e.clientY - rect.top, text: `+${formatNum(value)}` }]);
    setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 900);
  };

  const catchStar = () => {
    const t = Date.now();
    const bonus = rollStarBonus(s);
    setS((x) => applyStarBonus(x, bonus, t));
    setShooting(null);
    toast(bonus.text);
  };

  const rate = forgeRate(s, now || undefined);
  const baseRate = forgeRate(s);
  const tapValue = forgeTapValue(s, now || undefined);
  const buffs = s.buffs.filter((b) => b.until > now);
  const upgrades = availableUpgrades(s);
  const pending = pendingShards(s);

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Stardust" value={formatNum(s.dust)} />
          <Stat label="Per second" value={<span className={rate > baseRate ? "text-amber-300" : ""}>{formatNum(rate)}</span>} />
          <Stat label="Per tap" value={<span className={tapValue > forgeTapValue(s) ? "text-amber-300" : ""}>{formatNum(tapValue)}</span>} />
          <Stat label="Shards" value={formatNum(s.shards)} />
        </>
      }
    >
      <div aria-live="polite" className="flex flex-col gap-1.5 empty:hidden">
        {toasts.map((t) => (
          <p key={t.id} className="animate-[pop_0.2s_ease-out] rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-sm text-blue-100">{t.text}</p>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-[1fr_1.15fr]">
        {/* Left: the star */}
        <div className="flex flex-col gap-3">
          <div className="notebook relative flex min-h-80 flex-col items-center justify-center overflow-hidden rounded-2xl border p-6">
            {buffs.length > 0 && (
              <div className="absolute top-3 left-3 flex flex-col gap-1">
                {buffs.map((b) => (
                  <span key={b.kind} className="badge bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/40 ring-inset">
                    <Zap aria-hidden size={12} /> {b.kind === "supernova" ? "Supernova" : "Star Shower"} x{b.mult} · {Math.ceil((b.until - now) / 1000)}s
                  </span>
                ))}
              </div>
            )}
            <button
              type="button"
              onPointerDown={tap}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setS((x) => forgeTap(x, Date.now()));
                }
              }}
              aria-label={`Tap the star for ${formatNum(tapValue)} stardust`}
              className="relative size-52 touch-manipulation rounded-full transition select-none active:scale-95 sm:size-60"
            >
              <span aria-hidden className={`absolute inset-0 animate-pulse rounded-full ${buffs.length ? "bg-[radial-gradient(circle,rgb(251_191_36/0.5),rgb(139_92_246/0.3)_45%,transparent_70%)]" : "bg-[radial-gradient(circle,rgb(139_92_246/0.55),rgb(59_130_246/0.25)_45%,transparent_70%)]"}`} />
              <svg aria-hidden viewBox="0 0 100 100" className="relative h-full w-full drop-shadow-[0_0_30px_rgb(167_139_250/0.8)]">
                <defs>
                  <linearGradient id="forge-star" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#f5f3ff" />
                    <stop offset="0.5" stopColor="#c4b5fd" />
                    <stop offset="1" stopColor="#93c5fd" />
                  </linearGradient>
                </defs>
                <path d="M50 6 L61 37 L94 38 L68 58 L77 90 L50 71 L23 90 L32 58 L6 38 L39 37 Z" fill="url(#forge-star)" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
              {pops.map((p) => (
                <span key={p.id} aria-hidden className="pointer-events-none absolute animate-[float-up_0.9s_ease-out_forwards] text-lg font-semibold text-white" style={{ left: p.x, top: p.y }}>
                  {p.text}
                </span>
              ))}
            </button>
            <p className="mt-4 flex items-center gap-1.5 text-sm text-ink-soft">
              <Hand aria-hidden size={16} /> Tap the star
            </p>
            {shooting && (
              <button
                key={shooting.key}
                type="button"
                onClick={catchStar}
                aria-label="Catch the shooting star for a bonus"
                className="absolute left-0 animate-[shoot_9s_linear_forwards] rounded-full p-2"
                style={{ top: `${shooting.top}%` }}
              >
                <Sparkles aria-hidden size={32} className="text-amber-300 drop-shadow-[0_0_10px_#fbbf24]" />
              </button>
            )}
          </div>
          <p className="flex items-start gap-2 rounded-xl border border-white/10 bg-panel/60 px-3 py-2 text-sm text-ink-soft">
            <Newspaper aria-hidden size={16} className="mt-0.5 shrink-0" />
            <span>{news}</span>
          </p>
        </div>

        {/* Right: tabs */}
        <div className="flex min-w-0 flex-col gap-3">
          <div role="tablist" aria-label="Star Forge" className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-panel/60 p-1">
            {([
              ["store", "Store", Store],
              ["achievements", `${s.achievements.length}/${ACHIEVEMENTS.length}`, Award],
              ["rebirth", "Rebirth", Sparkle],
              ["stats", "Stats", BarChart3],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                aria-label={id === "achievements" ? `Achievements, ${label}` : undefined}
                onClick={() => setTab(id)}
                className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition sm:text-sm ${tab === id ? "bg-chalk text-white" : "text-ink-soft hover:text-white"}`}
              >
                <Icon aria-hidden size={15} /> <span className="truncate">{label}</span>
                {id === "rebirth" && pending > 0 && <span className="size-2 rounded-full bg-amber-300" aria-hidden />}
              </button>
            ))}
          </div>

          {tab === "store" && (
            <div className="flex flex-col gap-3">
              {upgrades.length > 0 && (
                <section aria-label="Upgrades" className="flex flex-col gap-1.5">
                  <h2 className="text-xs font-medium tracking-wide text-ink-soft uppercase">Upgrades</h2>
                  <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
                    {upgrades.map((u) => (
                      <ShopRow
                        key={u.id}
                        title={u.name}
                        detail={u.desc}
                        cost={u.cost}
                        can={s.dust >= u.cost}
                        onClick={() => setS((x) => forgeBuyUpgrade(x, u.id) ?? x)}
                        compact
                      />
                    ))}
                  </div>
                </section>
              )}

              <div className="flex flex-wrap items-center gap-1">
                {(["buy", "sell"] as const).map((m) => (
                  <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`btn min-h-9 px-3 capitalize ${mode === m ? "btn-chalk ring-1 ring-chalk" : "btn-ghost"}`}>
                    {m}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px bg-white/10" aria-hidden />
                {([1, 10, 100] as Qty[]).map((q) => (
                  <button key={q} aria-pressed={qty === q} onClick={() => setQty(q)} className={`btn min-h-9 px-3 ${qty === q ? "btn-chalk ring-1 ring-chalk" : "btn-ghost"}`}>
                    x{q}
                  </button>
                ))}
              </div>

              {mode === "buy" && (
                <ShopRow
                  title="Stronger Taps"
                  detail={`Level ${s.tapLevel} · doubles stardust per tap`}
                  cost={forgeTapCost(s.tapLevel)}
                  can={s.dust >= forgeTapCost(s.tapLevel)}
                  onClick={() => setS((x) => forgeBuyTap(x) ?? x)}
                />
              )}
              {FORGE_BUILDINGS.map((b, i) => {
                const id = b.id as ForgeBuildingId;
                const owned = s.owned[id] ?? 0;
                const prevOwned = i === 0 ? 1 : (s.owned[FORGE_BUILDINGS[i - 1].id] ?? 0);
                if (!owned && !prevOwned && allTime(s) < b.base / 2) return null;
                const each = owned ? forgeBuildingRate(s, id) / owned : forgeBuildingRate(s, id, 1);
                if (mode === "sell") {
                  if (!owned) return null;
                  const value = forgeSellValue(s, id, qty);
                  return (
                    <ShopRow
                      key={id}
                      title={`Sell ${Math.min(qty, owned)} ${Math.min(qty, owned) === 1 ? b.name : b.plural}`}
                      detail={`Get back half of what they cost`}
                      cost={value}
                      count={owned}
                      can
                      sell
                      onClick={() => setS((x) => forgeSell(x, id, qty) ?? x)}
                    />
                  );
                }
                const cost = forgeCost(s, id, qty);
                const share = rate > 0 ? Math.round((forgeBuildingRate(s, id) / baseRate) * 100) : 0;
                return (
                  <ShopRow
                    key={id}
                    title={qty > 1 ? `${b.name} x${qty}` : b.name}
                    detail={`${formatNum(each)}/s each${owned ? ` · ${share}% of your stardust` : ""}`}
                    cost={cost}
                    count={owned}
                    can={s.dust >= cost}
                    onClick={() => setS((x) => forgeBuy(x, id, qty) ?? x)}
                  />
                );
              })}
            </div>
          )}

          {tab === "achievements" && (
            <section aria-label="Achievements" className="flex flex-col gap-2">
              <p className="text-sm text-ink-soft">
                Each achievement adds 2% to all stardust. Bonus now: <strong className="text-white">+{Math.round(achievementBonus(s) * 100)}%</strong>
              </p>
              <ul className="grid max-h-[28rem] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {ACHIEVEMENTS.map((a) => {
                  const done = s.achievements.includes(a.id);
                  return (
                    <li key={a.id} className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${done ? "border-amber-300/40 bg-amber-400/10" : "border-white/10 bg-panel/50"}`}>
                      {done ? <Award aria-hidden size={16} className="mt-0.5 shrink-0 text-amber-300" /> : <Lock aria-hidden size={16} className="mt-0.5 shrink-0 text-white/30" />}
                      <span className="min-w-0">
                        <span className={`block text-sm font-medium ${done ? "text-white" : "text-ink-soft"}`}>
                          {a.name}
                          <span className="sr-only">{done ? " (earned)" : " (locked)"}</span>
                        </span>
                        <span className="block text-xs text-ink-soft">{a.desc}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {tab === "rebirth" && (
            <section aria-label="Rebirth" className="flex flex-col gap-3">
              <div className="rounded-2xl border border-white/10 bg-panel/60 p-4 text-sm text-ink-soft">
                <p>
                  Rebirth starts a new run with nothing, but you earn <strong className="text-white">Nebula Shards</strong> for all the stardust you have ever made. Every shard adds 2% to all stardust and taps, forever. Achievements and perks are kept.
                </p>
                <p className="mt-2">
                  Shards: <strong className="text-white">{s.shards}</strong> (bonus +{Math.round(shardBonus(s) * 100)}%) · to spend: <strong className="text-white">{shardsAvailable(s)}</strong>
                </p>
                <p className="mt-1">
                  Rebirth now for <strong className="text-amber-200">+{pending}</strong> shard{pending === 1 ? "" : "s"}.
                  {pending === 0 && ` First shard at ${formatNum(1e8)} stardust made in total.`}
                </p>
                <button
                  className="btn btn-pencil mt-3"
                  disabled={pending < 1}
                  onClick={() => {
                    if (window.confirm(`Rebirth for ${pending} Nebula Shard${pending === 1 ? "" : "s"}? Your stardust, buildings and upgrades reset.`)) {
                      setS((x) => forgeRebirth(x));
                      toast(`Reborn! +${pending} Nebula Shards`);
                    }
                  }}
                >
                  <Sparkle aria-hidden size={16} /> Rebirth
                </button>
              </div>
              <h2 className="text-xs font-medium tracking-wide text-ink-soft uppercase">Perks (cost shards)</h2>
              {PERKS.map((p) => {
                const owned = s.perks.includes(p.id);
                return (
                  <ShopRow
                    key={p.id}
                    title={owned ? `${p.name} (owned)` : p.name}
                    detail={p.desc}
                    cost={p.cost}
                    unit=" shards"
                    can={!owned && shardsAvailable(s) >= p.cost}
                    onClick={() => setS((x) => forgeBuyPerk(x, p.id) ?? x)}
                  />
                );
              })}
            </section>
          )}

          {tab === "stats" && <StatsPanel s={s} now={now} rate={baseRate} onReset={reset} onImport={(st) => setS(st)} toast={toast} />}
        </div>
      </div>
      <p className="text-center text-sm text-ink-soft">
        Progress saves on this device. While you are away your fleet keeps working (half speed, up to 2 hours, unless you have Night Shift).
      </p>
    </GameFrame>
  );
}

function StatsPanel({ s, now, rate, onReset, onImport, toast }: { s: ForgeState; now: number; rate: number; onReset: () => void; onImport: (s: ForgeState) => void; toast: (t: string) => void }) {
  const [code, setCode] = useState("");
  const minutes = s.started && now ? Math.max(0, Math.floor((now - s.started) / 60000)) : 0;
  const rows: Array<[string, string]> = [
    ["Stardust in the bank", formatNum(s.dust)],
    ["Made this run", formatNum(s.total)],
    ["Made all time", formatNum(allTime(s))],
    ["Per second", formatNum(rate)],
    ["Best per second", formatNum(s.bestRate)],
    ["Star taps", formatNum(s.taps)],
    ["Shooting stars caught", formatNum(s.stars)],
    ["Buildings owned", formatNum(Object.values(s.owned).reduce((a, b) => a + (b ?? 0), 0))],
    ["Upgrades owned", String(s.upgrades.length)],
    ["Achievements", `${s.achievements.length} of ${ACHIEVEMENTS.length}`],
    ["Rebirths", String(s.rebirths)],
    ["Playing since", minutes < 60 ? `${minutes} min ago` : minutes < 2880 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} days ago`],
  ];
  return (
    <section aria-label="Stats" className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-2xl border border-white/10 bg-panel/60 p-4 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-soft">{k}</dt>
            <dd className="text-right font-medium text-white tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-panel/60 p-4">
        <p className="text-sm font-medium text-white">Save code</p>
        <p className="text-xs text-ink-soft">Copy your save to move it to another device, or paste a code to load one.</p>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={3}
          aria-label="Save code"
          className="w-full rounded-lg border border-white/15 bg-paper/60 p-2 font-mono text-xs text-white"
          placeholder="Paste a save code here"
        />
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-chalk"
            onClick={async () => {
              const c = exportSave(s);
              setCode(c);
              try {
                await navigator.clipboard.writeText(c);
                toast("Save code copied.");
              } catch {
                toast("Save code is in the box. Copy it from there.");
              }
            }}
          >
            Export
          </button>
          <button
            className="btn btn-ghost"
            disabled={!code.trim()}
            onClick={() => {
              const st = importSave(code);
              if (!st) return toast("That save code didn't work.");
              if (window.confirm("Load this save? Your current progress will be replaced.")) {
                onImport(st);
                toast("Save loaded.");
              }
            }}
          >
            Import
          </button>
          <button
            className="btn btn-ghost ml-auto"
            onClick={() => {
              if (window.confirm("Start Star Forge over from zero? This also clears shards, perks and achievements.")) onReset();
            }}
          >
            <RotateCcw aria-hidden size={14} /> Start over
          </button>
        </div>
      </div>
    </section>
  );
}

function ShopRow(props: { title: string; detail: string; cost: number; can: boolean; count?: number; onClick: () => void; compact?: boolean; sell?: boolean; unit?: string }) {
  const { title, detail, cost, can, count, onClick, compact, sell, unit } = props;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!can}
      className={`flex items-center gap-3 rounded-xl border border-white/10 bg-[#170f2e] text-left transition enabled:hover:border-blue-400/50 enabled:hover:bg-[#1f1540] disabled:opacity-50 ${compact ? "px-3 py-2" : "px-4 py-3"}`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block font-medium text-white ${compact ? "text-sm" : ""}`}>{title}</span>
        <span className="block text-xs text-ink-soft">{detail}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`block text-sm font-semibold tabular-nums ${sell ? "text-emerald-300" : can ? "text-blue-200" : "text-ink-soft"}`}>
          {sell ? "+" : ""}
          {formatNum(cost)}
          {unit ?? ""}
        </span>
        {count !== undefined && <span className="block text-xs text-ink-soft tabular-nums">owned {count}</span>}
      </span>
    </button>
  );
}
