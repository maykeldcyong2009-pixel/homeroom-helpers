"use client";
/**
 * Pomodoro timer: 25 min focus, 5 min short break, 15 min long break.
 * State lives in localStorage (as an end time), so it keeps counting while
 * the Study Kit is closed, across pages and even after a reload.
 */
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useStoredState } from "@/lib/client/store";

export type PomodoroMode = "focus" | "short" | "long";
export const MODES: Record<PomodoroMode, { label: string; minutes: number }> = {
  focus: { label: "Focus", minutes: 25 },
  short: { label: "Short break", minutes: 5 },
  long: { label: "Long break", minutes: 15 },
};

export interface PomodoroState {
  mode: PomodoroMode;
  /** Epoch ms when the timer ends (null = paused). */
  endAt: number | null;
  /** Remaining ms while paused. */
  remaining: number;
  /** Focus sessions completed. */
  done: number;
}

const INITIAL: PomodoroState = { mode: "focus", endAt: null, remaining: MODES.focus.minutes * 60_000, done: 0 };

export const usePomodoroState = () => useStoredState<PomodoroState>("hh:pomodoro", INITIAL);

/** A cheerful school-bell "ding" made with WebAudio (no sound files needed). */
function ding() {
  try {
    const ctx = new AudioContext();
    [880, 1175, 1568].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  } catch {
    /* audio not available */
  }
}

/**
 * Ticks once a second while running. Exactly one caller (the Study Kit drawer,
 * always mounted in the layout) passes handleEnd: true to ring the bell and
 * move on to the next session.
 */
export function usePomodoroTicker({ handleEnd }: { handleEnd: boolean }) {
  const [state, setState] = usePomodoroState();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!state.endAt) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (handleEnd && state.endAt && t >= state.endAt) {
        ding();
        // Focus -> break (every 4th break is long); break -> focus.
        setState((s) => {
          if (!s.endAt || Date.now() < s.endAt) return s; // already handled
          const done = s.mode === "focus" ? s.done + 1 : s.done;
          const next: PomodoroMode = s.mode === "focus" ? (done % 4 === 0 ? "long" : "short") : "focus";
          return { mode: next, endAt: null, remaining: MODES[next].minutes * 60_000, done };
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state.endAt, setState, handleEnd]);

  const remaining = state.endAt ? Math.max(0, state.endAt - now) : state.remaining;
  return { state, setState, remaining, running: !!state.endAt };
}

export const fmt = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

export function Pomodoro({ timer }: { timer: ReturnType<typeof usePomodoroTicker> }) {
  const { state, setState, remaining, running } = timer;
  const mode = MODES[state.mode];
  const pct = 1 - remaining / (mode.minutes * 60_000);

  const start = () => setState((s) => ({ ...s, endAt: Date.now() + s.remaining }));
  const pause = () => setState((s) => ({ ...s, endAt: null, remaining: Math.max(0, (s.endAt ?? 0) - Date.now()) }));
  const reset = () => setState((s) => ({ ...s, endAt: null, remaining: MODES[s.mode].minutes * 60_000 }));
  const switchMode = (m: PomodoroMode) => setState((s) => ({ ...s, mode: m, endAt: null, remaining: MODES[m].minutes * 60_000 }));

  return (
    <div className="flex flex-col items-center gap-5">
      <div role="group" aria-label="Timer type" className="flex flex-wrap justify-center gap-2">
        {(Object.keys(MODES) as PomodoroMode[]).map((m) => (
          <button key={m} type="button" className="chip" aria-pressed={state.mode === m} onClick={() => switchMode(m)}>
            {MODES[m].label}
          </button>
        ))}
      </div>

      {/* Clock face */}
      <div className="relative flex h-56 w-56 items-center justify-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="44" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
          <circle
            cx="50" cy="50" r="44" fill="none"
            stroke={state.mode === "focus" ? "#FFFFFF" : "#6EE7B7"}
            strokeWidth="8" strokeLinecap="round"
            strokeDasharray={`${(pct * 276.5).toFixed(1)} 276.5`}
          />
        </svg>
        <div className="relative text-center">
          <p className="text-5xl font-semibold tracking-tight text-white tabular-nums" aria-live="off">{fmt(remaining)}</p>
          <p className="text-sm font-medium text-ink-soft">{mode.label}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {running ? (
          <button type="button" className="btn btn-pencil w-32" onClick={pause}><Pause aria-hidden size={16} /> Pause</button>
        ) : (
          <button type="button" className="btn btn-pencil w-32" onClick={start}><Play aria-hidden size={16} /> Start</button>
        )}
        <button type="button" className="btn btn-ghost" onClick={reset}><RotateCcw aria-hidden size={16} /> Reset</button>
      </div>

      <p className="text-center text-sm text-ink-soft">
        Focus sessions finished: <strong className="font-semibold text-white">{state.done || "none yet"}</strong>
        {state.done > 0 && (
          <button type="button" className="ml-2 underline" onClick={() => setState((s) => ({ ...s, done: 0 }))}>
            reset
          </button>
        )}
      </p>
      <p className="sr-only" aria-live="polite">{remaining === 0 ? "Time's up!" : ""}</p>
    </div>
  );
}
