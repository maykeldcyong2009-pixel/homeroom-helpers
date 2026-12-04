"use client";
/** Best scores for the mini-games, kept in this browser only. */
import { useCallback } from "react";
import { useStoredState } from "./store";

export const BEST_KEY = "hh:games:best";
const NO_SCORES: Record<string, number> = Object.freeze({}) as Record<string, number>;

/**
 * Returns all best scores and a `report(key, score)` that saves the score if
 * it beats the old one. Pass `lowerIsBetter` for scores like "moves".
 * report() returns true when it was a new best.
 */
export function useBestScores() {
  const [best, setBest] = useStoredState<Record<string, number>>(BEST_KEY, NO_SCORES);
  const report = useCallback(
    (key: string, score: number, lowerIsBetter = false): boolean => {
      const old = best[key];
      const better = old === undefined || (lowerIsBetter ? score < old : score > old);
      if (better) setBest((prev) => ({ ...prev, [key]: score }));
      return better;
    },
    [best, setBest],
  );
  return { best, report };
}
