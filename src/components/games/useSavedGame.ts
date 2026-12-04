"use client";
/**
 * Keeps an idle game's progress in localStorage. The state lives in React
 * (it changes many times a second) and is written every few seconds, when
 * the tab is hidden, and when the page closes.
 */
import { useCallback, useEffect, useRef, useState } from "react";

interface Saved<T> {
  v: 1;
  at: number;
  state: T;
}

/**
 * `onLoad(saved, secondsAway)` can add offline earnings. Returns
 * [state, setState, loaded, reset].
 */
export function useSavedGame<T>(key: string, start: T, onLoad?: (saved: T, secondsAway: number) => T) {
  const [state, setState] = useState<T>(start);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);
  const onLoadRef = useRef(onLoad);

  useEffect(() => {
    let next = start;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as Saved<T>;
        if (saved?.v === 1 && saved.state) {
          const away = Math.max(0, (Date.now() - saved.at) / 1000);
          next = onLoadRef.current ? onLoadRef.current({ ...start, ...saved.state }, away) : { ...start, ...saved.state };
        }
      }
    } catch {
      /* blocked or broken storage: start fresh */
    }
    // Loading saved progress has to happen after the first (server-matching) render.
    setState(next);
    setLoaded(true);
  }, [key, start]);

  const save = useCallback(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify({ v: 1, at: Date.now(), state: ref.current } satisfies Saved<T>));
    } catch {
      /* storage full or blocked */
    }
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(save, 5000);
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [loaded, save]);

  const reset = useCallback(() => {
    ref.current = start;
    setState(start);
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }, [key, start]);

  return [state, setState, loaded, reset] as const;
}

/** Calls `fn(seconds)` about 10 times a second while mounted. */
export function useGameLoop(fn: (dt: number) => void, enabled = true) {
  const cb = useRef(fn);
  useEffect(() => {
    cb.current = fn;
  });
  useEffect(() => {
    if (!enabled) return;
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      cb.current(Math.min(5, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(t);
  }, [enabled]);
}
