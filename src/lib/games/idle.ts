/**
 * Rules for the clicker and tycoon games (pure functions, unit tested):
 * Star Forge (clicker), Galaxy Tycoon (idle businesses) and Comet Café
 * (a day-by-day snack stand).
 */
import type { Rand } from "./logic";

/** 1234 -> "1.23K", 5.6e9 -> "5.60B". */
export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return "∞";
  const abs = Math.abs(n);
  if (abs < 1000) return abs < 10 && n % 1 !== 0 ? n.toFixed(1) : Math.floor(n).toString();
  const units = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  let i = -1;
  let v = n;
  while (Math.abs(v) >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toFixed(Math.abs(v) < 100 ? 2 : 1)}${units[i]}`;
}

/** Cost of buying `count` more of something whose price grows by `growth` each time. */
export function bulkCost(base: number, growth: number, owned: number, count = 1): number {
  const first = base * growth ** owned;
  return Math.ceil(growth === 1 ? first * count : (first * (growth ** count - 1)) / (growth - 1));
}

/** How many owned-count milestones have been passed (each one doubles output or speed). */
export function milestones(owned: number, steps: readonly number[]): number {
  return steps.filter((s) => owned >= s).length;
}

// ---------------------------------------------------------------- Star Forge

export const FORGE_BUILDINGS = [
  { id: "probe", name: "Space Probe", base: 15, rate: 0.1 },
  { id: "scope", name: "Telescope", base: 110, rate: 1 },
  { id: "sat", name: "Satellite", base: 1200, rate: 8 },
  { id: "moon", name: "Moon Base", base: 13000, rate: 45 },
  { id: "mine", name: "Comet Mine", base: 140000, rate: 250 },
  { id: "factory", name: "Star Factory", base: 1.5e6, rate: 1400 },
  { id: "engine", name: "Galaxy Engine", base: 2.2e7, rate: 8000 },
  { id: "gate", name: "Wormhole Gate", base: 3.5e8, rate: 45000 },
] as const;
export type ForgeBuildingId = (typeof FORGE_BUILDINGS)[number]["id"];

export const FORGE_GROWTH = 1.15;
/** Owning this many of one building doubles its output each time. */
export const FORGE_MILESTONES = [10, 25, 50, 100, 150] as const;

export interface ForgeState {
  dust: number;
  total: number;
  taps: number;
  tapLevel: number;
  owned: Partial<Record<ForgeBuildingId, number>>;
}

export const FORGE_START: ForgeState = { dust: 0, total: 0, taps: 0, tapLevel: 0, owned: {} };

export function forgeBuildingRate(id: ForgeBuildingId, owned: number): number {
  const b = FORGE_BUILDINGS.find((x) => x.id === id)!;
  return b.rate * owned * 2 ** milestones(owned, FORGE_MILESTONES);
}

/** Stardust per second from everything owned. */
export function forgeRate(s: ForgeState): number {
  return FORGE_BUILDINGS.reduce((sum, b) => sum + forgeBuildingRate(b.id, s.owned[b.id] ?? 0), 0);
}

/** Stardust per tap: doubles with each tap upgrade, plus a share of the per-second rate. */
export function forgeTapValue(s: ForgeState): number {
  return 2 ** s.tapLevel + forgeRate(s) * 0.03 * s.tapLevel;
}

export const forgeTapCost = (level: number) => Math.ceil(60 * 9 ** level);
export const forgeCost = (id: ForgeBuildingId, owned: number) =>
  bulkCost(FORGE_BUILDINGS.find((b) => b.id === id)!.base, FORGE_GROWTH, owned);

export function forgeTap(s: ForgeState, times = 1): ForgeState {
  const gain = forgeTapValue(s) * times;
  return { ...s, dust: s.dust + gain, total: s.total + gain, taps: s.taps + times };
}

export function forgeTick(s: ForgeState, seconds: number): ForgeState {
  const gain = forgeRate(s) * seconds;
  return gain ? { ...s, dust: s.dust + gain, total: s.total + gain } : s;
}

export function forgeBuy(s: ForgeState, id: ForgeBuildingId): ForgeState | null {
  const owned = s.owned[id] ?? 0;
  const cost = forgeCost(id, owned);
  if (s.dust < cost) return null;
  return { ...s, dust: s.dust - cost, owned: { ...s.owned, [id]: owned + 1 } };
}

export function forgeBuyTap(s: ForgeState): ForgeState | null {
  const cost = forgeTapCost(s.tapLevel);
  if (s.dust < cost) return null;
  return { ...s, dust: s.dust - cost, tapLevel: s.tapLevel + 1 };
}

// ---------------------------------------------------------------- Galaxy Tycoon

export const TYCOON_BIZ = [
  { id: "cart", name: "Snack Cart", cost: 5, revenue: 1, seconds: 1.2, manager: 900 },
  { id: "taxi", name: "Space Taxi", cost: 70, revenue: 50, seconds: 3, manager: 12000 },
  { id: "repair", name: "Robot Repair", cost: 800, revenue: 450, seconds: 6, manager: 90000 },
  { id: "farm", name: "Moon Farm", cost: 9500, revenue: 3800, seconds: 12, manager: 450000 },
  { id: "mine", name: "Asteroid Mine", cost: 110000, revenue: 45000, seconds: 25, manager: 1.5e6 },
  { id: "rocket", name: "Rocket Factory", cost: 1.3e6, revenue: 550000, seconds: 90, manager: 1.2e7 },
  { id: "resort", name: "Planet Resort", cost: 1.6e7, revenue: 6.5e6, seconds: 300, manager: 1.3e8 },
] as const;
export type BizId = (typeof TYCOON_BIZ)[number]["id"];

export const TYCOON_GROWTH = 1.12;
/** Owning this many of one business doubles its speed each time. */
export const TYCOON_MILESTONES = [25, 50, 100, 200, 300] as const;

export interface BizState {
  owned: number;
  progress: number; // 0..1 through the current job
  running: boolean;
  manager: boolean;
}

export interface TycoonState {
  cash: number;
  total: number;
  biz: Partial<Record<BizId, BizState>>;
}

export const TYCOON_START: TycoonState = {
  cash: 0,
  total: 0,
  biz: { cart: { owned: 1, progress: 0, running: false, manager: false } },
};

const bizInfo = (id: BizId) => TYCOON_BIZ.find((b) => b.id === id)!;
const bizOf = (s: TycoonState, id: BizId): BizState => s.biz[id] ?? { owned: 0, progress: 0, running: false, manager: false };

export function bizSeconds(id: BizId, owned: number): number {
  return bizInfo(id).seconds / 2 ** milestones(owned, TYCOON_MILESTONES);
}
export function bizRevenue(id: BizId, owned: number): number {
  return bizInfo(id).revenue * owned;
}
export const bizCost = (id: BizId, owned: number, count = 1) => bulkCost(bizInfo(id).cost, TYCOON_GROWTH, owned, count);

/** Money per second from businesses that run on their own (have a manager). */
export function tycoonIncome(s: TycoonState): number {
  return TYCOON_BIZ.reduce((sum, b) => {
    const st = bizOf(s, b.id);
    return st.manager && st.owned ? sum + bizRevenue(b.id, st.owned) / bizSeconds(b.id, st.owned) : sum;
  }, 0);
}

/** Start a job by hand (businesses with a manager start themselves). */
export function tycoonStart(s: TycoonState, id: BizId): TycoonState {
  const st = bizOf(s, id);
  if (!st.owned || st.running || st.manager) return s;
  return { ...s, biz: { ...s.biz, [id]: { ...st, running: true } } };
}

export function tycoonTick(s: TycoonState, dt: number): TycoonState {
  let earned = 0;
  const biz: TycoonState["biz"] = { ...s.biz };
  let changed = false;
  for (const b of TYCOON_BIZ) {
    const st = biz[b.id];
    if (!st || !st.owned || !(st.running || st.manager)) continue;
    changed = true;
    let progress = st.progress + dt / bizSeconds(b.id, st.owned);
    let running = st.running;
    if (progress >= 1) {
      if (st.manager) {
        const jobs = Math.floor(progress);
        earned += jobs * bizRevenue(b.id, st.owned);
        progress -= jobs;
      } else {
        earned += bizRevenue(b.id, st.owned);
        progress = 0;
        running = false;
      }
    }
    biz[b.id] = { ...st, progress, running };
  }
  if (!changed) return s;
  return { cash: s.cash + earned, total: s.total + earned, biz };
}

export function tycoonBuy(s: TycoonState, id: BizId, count = 1): TycoonState | null {
  const st = bizOf(s, id);
  const cost = bizCost(id, st.owned, count);
  if (s.cash < cost || count < 1) return null;
  return { ...s, cash: s.cash - cost, biz: { ...s.biz, [id]: { ...st, owned: st.owned + count } } };
}

/** How many more you could buy right now (for a "Max" button). */
export function tycoonMaxBuy(s: TycoonState, id: BizId): number {
  const owned = bizOf(s, id).owned;
  let n = 0;
  while (n < 1000 && bizCost(id, owned, n + 1) <= s.cash) n++;
  return n;
}

export function tycoonHire(s: TycoonState, id: BizId): TycoonState | null {
  const st = bizOf(s, id);
  const cost = bizInfo(id).manager;
  if (st.manager || !st.owned || s.cash < cost) return null;
  return { ...s, cash: s.cash - cost, biz: { ...s.biz, [id]: { ...st, manager: true, running: true } } };
}

// ---------------------------------------------------------------- Comet Café

export type Weather = "sunny" | "cloudy" | "rainy" | "heatwave";
export const WEATHERS: Weather[] = ["sunny", "cloudy", "rainy", "heatwave"];
/** Customers who walk by, and the price they think is fair, for each kind of day. */
export const WEATHER_INFO: Record<Weather, { label: string; crowd: number; fairPrice: number }> = {
  sunny: { label: "Sunny", crowd: 60, fairPrice: 1.5 },
  cloudy: { label: "Cloudy", crowd: 40, fairPrice: 1.2 },
  rainy: { label: "Rainy", crowd: 22, fairPrice: 1 },
  heatwave: { label: "Heat wave", crowd: 95, fairPrice: 2.25 },
};
export const CAFE_DAYS = 21;
export const CUP_COST = 0.35;
export const SIGN_COST = 2;

export interface CafeChoice {
  cups: number;
  price: number;
  signs: number;
}
export interface CafeDay {
  day: number;
  weather: Weather;
  demand: number;
  sold: number;
  cups: number;
  price: number;
  revenue: number;
  costs: number;
  profit: number;
}
export interface CafeState {
  day: number; // the day about to be played (1-based)
  cash: number;
  reputation: number; // 0.6 .. 1.5
  forecast: Weather;
  history: CafeDay[];
}

export function cafeNew(rand: Rand = Math.random): CafeState {
  return { day: 1, cash: 20, reputation: 1, forecast: pickWeather(rand), history: [] };
}

function pickWeather(rand: Rand): Weather {
  const r = rand();
  return r < 0.4 ? "sunny" : r < 0.7 ? "cloudy" : r < 0.88 ? "rainy" : "heatwave";
}

/** Most cups you can afford with the cash left after signs. */
export function cafeMaxCups(cash: number, signs: number): number {
  return Math.max(0, Math.floor((cash - signs * SIGN_COST + 1e-9) / CUP_COST));
}

/** How many people want to buy at this price (before running out). */
export function cafeDemand(weather: Weather, price: number, signs: number, reputation: number): number {
  const w = WEATHER_INFO[weather];
  const priceFactor = Math.min(1.6, Math.max(0, 1.6 - 0.6 * (price / w.fairPrice)));
  const signFactor = 1 + 0.25 * Math.sqrt(Math.max(0, signs));
  return w.crowd * priceFactor * signFactor * reputation;
}

export function cafePlayDay(s: CafeState, choice: CafeChoice, rand: Rand = Math.random): CafeState {
  const signs = Math.max(0, Math.floor(choice.signs));
  const cups = Math.min(Math.max(0, Math.floor(choice.cups)), cafeMaxCups(s.cash, signs));
  const price = Math.max(0.05, Math.round(choice.price * 100) / 100);
  // The forecast is right 80% of the time.
  const weather = rand() < 0.8 ? s.forecast : pickWeather(rand);
  const demand = Math.round(cafeDemand(weather, price, signs, s.reputation) * (0.85 + 0.3 * rand()));
  const sold = Math.min(demand, cups);
  const revenue = Math.round(sold * price * 100) / 100;
  const costs = Math.round((cups * CUP_COST + signs * SIGN_COST) * 100) / 100;
  const fair = WEATHER_INFO[weather].fairPrice;

  let reputation = s.reputation;
  if (sold > 0) reputation += price <= fair ? 0.03 : price > fair * 1.5 ? -0.05 : 0;
  if (demand > cups && demand > 0) reputation -= 0.06 * ((demand - cups) / demand); // turned people away
  reputation = Math.min(1.5, Math.max(0.6, Math.round(reputation * 1000) / 1000));

  const day: CafeDay = { day: s.day, weather, demand, sold, cups, price, revenue, costs, profit: Math.round((revenue - costs) * 100) / 100 };
  return {
    day: s.day + 1,
    cash: Math.round((s.cash + revenue - costs) * 100) / 100,
    reputation,
    forecast: pickWeather(rand),
    history: [...s.history, day],
  };
}
