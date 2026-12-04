/**
 * Pinpoint (map guessing game): pure rules, tested in tests/geo.test.ts.
 * The map is a plain equirectangular projection: x = lon + 180, y = 90 - lat
 * (0..360 by 0..180), the same units as public/games/world.txt.
 */
import { PLACES, type Place, type Region } from "./places";

export const ROUNDS = 5;
export const MAX_POINTS = 5000;

/** Great-circle distance in kilometres. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Points for one guess: 5000 within 25 km, then fading with distance. A hint halves them. */
export function roundPoints(km: number, hint = false): number {
  const full = km <= 25 ? MAX_POINTS : Math.round(MAX_POINTS * Math.exp(-(km - 25) / 1800));
  return hint ? Math.round(full / 2) : full;
}

export function formatKm(km: number): string {
  if (km < 1) return "less than 1 km";
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

export const toMap = (lat: number, lon: number): [number, number] => [lon + 180, 90 - lat];
export const fromMap = (x: number, y: number): [number, number] => [90 - y, x - 180];

export type Mode = "world" | Region;

/** The places for a game, shuffled. In world mode the first rounds come from different regions. */
export function shuffledPlaces(mode: Mode, rand: () => number = Math.random): Place[] {
  const pool = PLACES.filter((p) => mode === "world" || p.region === mode);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (mode !== "world") return pool;
  const first: Place[] = [];
  const seen = new Set<Region>();
  for (const p of pool) {
    if (!seen.has(p.region)) {
      seen.add(p.region);
      first.push(p);
    }
  }
  return [...first, ...pool.filter((p) => !first.includes(p))];
}
