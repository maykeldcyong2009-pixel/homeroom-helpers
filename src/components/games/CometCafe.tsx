"use client";
/**
 * Comet Café: run a smoothie stand on a space station for 21 days. Each
 * morning, read the forecast, then choose how many cups to make, the price
 * and how many signs to put up.
 */
import { Cloud, CloudRain, Minus, Plus, RotateCcw, Sun, Thermometer, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useBestScores } from "@/lib/client/games";
import {
  CAFE_DAYS, cafeDemand, cafeMaxCups, cafeNew, cafePlayDay, type CafeState, CUP_COST, SIGN_COST, type Weather,
  WEATHER_INFO,
} from "@/lib/games/idle";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useSavedGame } from "./useSavedGame";

const GAME = gameById("cafe")!;
const START: CafeState = cafeNew(() => 0.1);
const WEATHER_ICON: Record<Weather, LucideIcon> = { sunny: Sun, cloudy: Cloud, rainy: CloudRain, heatwave: Thermometer };
const money = (n: number) => `$${n.toFixed(2)}`;

export function CometCafe() {
  const { best, report } = useBestScores();
  const [s, setS, , reset] = useSavedGame("hh:games:cafe", START);
  const [cups, setCups] = useState(30);
  const [price, setPrice] = useState(1.25);
  const [signs, setSigns] = useState(1);
  const [newBest, setNewBest] = useState(false);

  const over = s.day > CAFE_DAYS;
  const maxCups = cafeMaxCups(s.cash, signs);
  const cupsNow = Math.min(cups, maxCups);
  const spend = cupsNow * CUP_COST + signs * SIGN_COST;
  const last = s.history.at(-1);
  const ForecastIcon = WEATHER_ICON[s.forecast];
  const hint = Math.round(cafeDemand(s.forecast, price, signs, s.reputation));

  const open = () => {
    const next = cafePlayDay(s, { cups: cupsNow, price, signs });
    setS(next);
    if (next.day > CAFE_DAYS) setNewBest(report("cafe", Math.round(next.cash * 100) / 100));
  };

  const restart = () => {
    reset();
    setS(cafeNew());
    setNewBest(false);
  };

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Day" value={`${Math.min(s.day, CAFE_DAYS)}/${CAFE_DAYS}`} />
          <Stat label="Cash" value={money(s.cash)} />
          <Stat label="Reputation" value={`${Math.round(s.reputation * 100)}%`} />
          <Stat label="Best" value={best.cafe !== undefined ? money(best.cafe) : "–"} />
        </>
      }
    >
      {last && (
        <div role="status" className="rounded-2xl border border-white/10 bg-panel/70 p-4">
          <p className="text-sm text-ink-soft">
            Day {last.day} was <strong className="text-white">{WEATHER_INFO[last.weather].label.toLowerCase()}</strong>. {last.demand} people wanted a smoothie, you sold{" "}
            <strong className="text-white">{last.sold}</strong> of {last.cups} at {money(last.price)}.
          </p>
          <p className={`mt-1 text-lg font-semibold ${last.profit >= 0 ? "text-emerald-300" : "text-apple-dark"}`}>
            {last.profit >= 0 ? "Profit" : "Loss"} {money(Math.abs(last.profit))}
          </p>
          {last.sold === last.cups && last.demand > last.cups && <p className="text-xs text-ink-soft">You sold out. Make more cups next time.</p>}
          {last.sold < last.cups * 0.5 && last.cups > 0 && <p className="text-xs text-ink-soft">Lots of cups left over. Try a lower price, more signs or fewer cups.</p>}
        </div>
      )}

      {over ? (
        <div className="notebook flex flex-col items-center gap-3 rounded-2xl border p-8 text-center">
          <p className="text-2xl font-semibold text-white">Season over: {money(s.cash)}</p>
          <p className="text-ink-soft">
            You started with $20.00{newBest ? ". New best!" : "."} {s.cash > 20 ? `That's ${money(s.cash - 20)} profit.` : "Try a different strategy next season."}
          </p>
          <button className="btn btn-pencil" onClick={restart}>
            <RotateCcw aria-hidden size={16} /> New season
          </button>
        </div>
      ) : (
        <div className="notebook flex flex-col gap-5 rounded-2xl border p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white">
              <ForecastIcon aria-hidden size={24} />
            </span>
            <div>
              <p className="font-medium text-white">Forecast for day {s.day}: {WEATHER_INFO[s.forecast].label}</p>
              <p className="text-xs text-ink-soft">Forecasts are right most days, not all.</p>
            </div>
          </div>

          <Stepper
            label="Smoothies to make"
            value={cupsNow}
            display={`${cupsNow} cups · ${money(cupsNow * CUP_COST)}`}
            min={0}
            max={maxCups}
            step={5}
            onChange={setCups}
          />
          <Stepper label="Price per cup" value={price} display={money(price)} min={0.25} max={5} step={0.25} onChange={setPrice} />
          <Stepper label="Signs" value={signs} display={`${signs} · ${money(signs * SIGN_COST)}`} min={0} max={6} step={1} onChange={setSigns} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-sm text-ink-soft">
              Today costs <strong className="text-white">{money(spend)}</strong>. About {hint} customers expected at this price.
            </p>
            <button className="btn btn-pencil" onClick={open} disabled={spend > s.cash + 1e-9}>
              Open the café
            </button>
          </div>
        </div>
      )}

      {s.history.length > 0 && (
        <details className="rounded-2xl border border-white/10 bg-panel/50 p-4">
          <summary className="cursor-pointer text-sm font-medium text-white">Past days</summary>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-ink-soft tabular-nums">
            {[...s.history].reverse().map((d) => (
              <li key={d.day} className="flex justify-between gap-3">
                <span>Day {d.day} · {WEATHER_INFO[d.weather].label} · sold {d.sold}/{d.cups} at {money(d.price)}</span>
                <span className={d.profit >= 0 ? "text-emerald-300" : "text-apple-dark"}>{d.profit >= 0 ? "+" : "−"}{money(Math.abs(d.profit))}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-center text-sm text-ink-soft">
        Hot days bring crowds who will pay more. Rain keeps people away. Fair prices raise your reputation; selling out or overcharging lowers it.
      </p>
    </GameFrame>
  );
}

function Stepper(props: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const { label, value, display, min, max, step, onChange } = props;
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-white">{label}</span>
        <span className="text-sm text-blue-200 tabular-nums">{display}</span>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-ghost size-11 shrink-0 p-0" onClick={() => set(value - step)} disabled={value <= min} aria-label={`Less: ${label}`}>
          <Minus aria-hidden size={16} />
        </button>
        <input
          type="range"
          min={min}
          max={Math.max(min, max)}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          aria-valuetext={display}
          className="h-2 w-full cursor-pointer accent-violet-500"
        />
        <button type="button" className="btn btn-ghost size-11 shrink-0 p-0" onClick={() => set(value + step)} disabled={value >= max} aria-label={`More: ${label}`}>
          <Plus aria-hidden size={16} />
        </button>
      </div>
    </div>
  );
}
