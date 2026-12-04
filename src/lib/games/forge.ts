/**
 * Star Forge rules (pure functions, unit tested): buildings, upgrades,
 * achievements, shooting-star bonuses, rebirth with Nebula Shards and perks.
 * Anything that depends on the time takes `now` (ms) so tests can control it.
 */
import { bulkCost, formatNum } from "./idle";
import type { Rand } from "./logic";

// ---------------------------------------------------------------- Buildings

export const FORGE_BUILDINGS = [
  { id: "probe", name: "Space Probe", plural: "Space Probes", base: 15, rate: 0.1 },
  { id: "scope", name: "Telescope", plural: "Telescopes", base: 110, rate: 1 },
  { id: "sat", name: "Satellite", plural: "Satellites", base: 1200, rate: 8 },
  { id: "moon", name: "Moon Base", plural: "Moon Bases", base: 13000, rate: 45 },
  { id: "mine", name: "Comet Mine", plural: "Comet Mines", base: 140000, rate: 250 },
  { id: "factory", name: "Star Factory", plural: "Star Factories", base: 1.5e6, rate: 1400 },
  { id: "engine", name: "Galaxy Engine", plural: "Galaxy Engines", base: 2.2e7, rate: 8000 },
  { id: "gate", name: "Wormhole Gate", plural: "Wormhole Gates", base: 3.5e8, rate: 45000 },
  { id: "sphere", name: "Dyson Sphere", plural: "Dyson Spheres", base: 5.5e9, rate: 270000 },
  { id: "weaver", name: "Nebula Weaver", plural: "Nebula Weavers", base: 8e10, rate: 1.6e6 },
  { id: "quasar", name: "Quasar Core", plural: "Quasar Cores", base: 1.2e12, rate: 1e7 },
  { id: "loom", name: "Multiverse Loom", plural: "Multiverse Looms", base: 1.8e13, rate: 6.5e7 },
] as const;
export type ForgeBuildingId = (typeof FORGE_BUILDINGS)[number]["id"];
export const FORGE_GROWTH = 1.15;
/** Selling gives back this share of what the building cost. */
export const SELL_BACK = 0.5;

const building = (id: ForgeBuildingId) => FORGE_BUILDINGS.find((b) => b.id === id)!;

// ---------------------------------------------------------------- State

export type BuffKind = "supernova" | "shower";
export interface Buff {
  kind: BuffKind;
  mult: number;
  until: number;
}

export interface ForgeState {
  dust: number;
  /** Made in this run (since the last rebirth). */
  total: number;
  /** Made in all earlier runs. */
  lifetime: number;
  taps: number;
  tapLevel: number;
  owned: Partial<Record<ForgeBuildingId, number>>;
  upgrades: string[];
  achievements: string[];
  stars: number;
  /** Nebula Shards earned in total (spent ones still count for the bonus). */
  shards: number;
  shardsSpent: number;
  perks: string[];
  rebirths: number;
  buffs: Buff[];
  bestRate: number;
  started: number;
}

export const FORGE_START: ForgeState = {
  dust: 0, total: 0, lifetime: 0, taps: 0, tapLevel: 0, owned: {}, upgrades: [], achievements: [], stars: 0,
  shards: 0, shardsSpent: 0, perks: [], rebirths: 0, buffs: [], bestRate: 0, started: 0,
};

export const allTime = (s: ForgeState) => s.lifetime + s.total;
const has = (s: ForgeState, list: "upgrades" | "achievements" | "perks", id: string) => s[list].includes(id);

// ---------------------------------------------------------------- Perks (bought with Nebula Shards)

export const PERKS = [
  { id: "headstart", name: "Head Start", cost: 2, desc: "Begin every run with 10 Space Probes and 5 Telescopes." },
  { id: "magnet", name: "Star Magnet", cost: 4, desc: "Shooting stars show up twice as often." },
  { id: "charm", name: "Lucky Charm", cost: 8, desc: "Supernova and Star Shower last twice as long." },
  { id: "nightshift", name: "Night Shift", cost: 12, desc: "Earn at full speed while away, for up to 8 hours." },
  { id: "bargain", name: "Bargain Hunter", cost: 20, desc: "Buildings cost 10% less." },
  { id: "keepsake", name: "Keepsake", cost: 35, desc: "Keep your tap upgrades when you rebirth." },
] as const;
export type PerkId = (typeof PERKS)[number]["id"];

export const shardsAvailable = (s: ForgeState) => s.shards - s.shardsSpent;

export function forgeBuyPerk(s: ForgeState, id: PerkId): ForgeState | null {
  const p = PERKS.find((x) => x.id === id)!;
  if (has(s, "perks", id) || shardsAvailable(s) < p.cost) return null;
  return { ...s, shardsSpent: s.shardsSpent + p.cost, perks: [...s.perks, id] };
}

// ---------------------------------------------------------------- Upgrades

export type UpgradeKind = "building" | "global" | "tap";
export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  cost: number;
  kind: UpgradeKind;
  building?: ForgeBuildingId;
  /** global: extra production (0.1 = +10%); tap: share of per-second added to each tap. */
  amount?: number;
  unlocked: (s: ForgeState) => boolean;
}

const TIER_AT = [1, 10, 25, 50, 100, 200];
const TIER_COST = [8, 60, 600, 8000, 1e5, 2e6];
const MK = ["Mk II", "Mk III", "Mk IV", "Mk V", "Mk VI", "Mk VII"];

const GLOBAL = [
  { name: "Stardust Lens", cost: 2e4, amount: 0.05 },
  { name: "Cosmic Compass", cost: 5e5, amount: 0.05 },
  { name: "Gravity Tuner", cost: 2e7, amount: 0.1 },
  { name: "Solar Sails", cost: 8e8, amount: 0.1 },
  { name: "Dark Matter Filter", cost: 4e10, amount: 0.15 },
  { name: "Starlight Engine", cost: 2e12, amount: 0.15 },
  { name: "Event Horizon Map", cost: 1e14, amount: 0.2 },
  { name: "Big Bang Blueprint", cost: 5e15, amount: 0.25 },
];
const TAP_SHARE = [
  { name: "Glowing Gloves", cost: 5000, taps: 100 },
  { name: "Comet Fingers", cost: 5e5, taps: 500 },
  { name: "Meteor Knuckles", cost: 5e7, taps: 1500 },
  { name: "Nova Palms", cost: 5e9, taps: 4000 },
  { name: "Galaxy Grip", cost: 5e11, taps: 10000 },
];

export const UPGRADES: Upgrade[] = [
  ...FORGE_BUILDINGS.flatMap((b) =>
    TIER_AT.map((at, i): Upgrade => ({
      id: `${b.id}-${i + 1}`,
      name: `${b.name} ${MK[i]}`,
      desc: `${b.plural} make twice as much.`,
      cost: b.base * TIER_COST[i],
      kind: "building",
      building: b.id,
      unlocked: (s) => (s.owned[b.id] ?? 0) >= at,
    })),
  ),
  ...GLOBAL.map((g, i): Upgrade => ({
    id: `global-${i + 1}`,
    name: g.name,
    desc: `Everything makes ${Math.round(g.amount * 100)}% more stardust.`,
    cost: g.cost,
    kind: "global",
    amount: g.amount,
    unlocked: (s) => s.total >= g.cost / 4,
  })),
  ...TAP_SHARE.map((t, i): Upgrade => ({
    id: `tap-${i + 1}`,
    name: t.name,
    desc: "Each tap also gives 1% of your stardust per second.",
    cost: t.cost,
    kind: "tap",
    amount: 0.01,
    unlocked: (s) => s.taps >= t.taps,
  })),
].sort((a, b) => a.cost - b.cost);

export const upgradeById = (id: string) => UPGRADES.find((u) => u.id === id);

/** Upgrades you can see in the store right now (unlocked, not yet bought). */
export function availableUpgrades(s: ForgeState): Upgrade[] {
  return UPGRADES.filter((u) => !has(s, "upgrades", u.id) && u.unlocked(s));
}

export function forgeBuyUpgrade(s: ForgeState, id: string): ForgeState | null {
  const u = upgradeById(id);
  if (!u || has(s, "upgrades", id) || !u.unlocked(s) || s.dust < u.cost) return null;
  return { ...s, dust: s.dust - u.cost, upgrades: [...s.upgrades, id] };
}

// ---------------------------------------------------------------- Production

const activeBuffs = (s: ForgeState, now: number) => s.buffs.filter((b) => b.until > now);
const buffMult = (s: ForgeState, kind: BuffKind, now: number) =>
  activeBuffs(s, now).filter((b) => b.kind === kind).reduce((m, b) => m * b.mult, 1);

export function buildingMult(s: ForgeState, id: ForgeBuildingId): number {
  return 2 ** s.upgrades.filter((u) => upgradeById(u)?.building === id).length;
}

/** Bonus from achievements (+2% each) and Nebula Shards (+2% each). */
export const achievementBonus = (s: ForgeState) => 0.02 * s.achievements.length;
export const shardBonus = (s: ForgeState) => 0.02 * s.shards;

export function productionMult(s: ForgeState): number {
  const global = s.upgrades.reduce((sum, id) => {
    const u = upgradeById(id);
    return u?.kind === "global" ? sum + (u.amount ?? 0) : sum;
  }, 0);
  return (1 + achievementBonus(s)) * (1 + shardBonus(s)) * (1 + global);
}

/** Per-second output of one kind of building (no bonuses from buffs). */
export function forgeBuildingRate(s: ForgeState, id: ForgeBuildingId, owned = s.owned[id] ?? 0): number {
  return building(id).rate * owned * buildingMult(s, id) * productionMult(s);
}

/** Stardust per second. Pass `now` to include an active Supernova. */
export function forgeRate(s: ForgeState, now?: number): number {
  const base = FORGE_BUILDINGS.reduce((sum, b) => sum + forgeBuildingRate(s, b.id), 0);
  return now === undefined ? base : base * buffMult(s, "supernova", now);
}

export function forgeTapValue(s: ForgeState, now?: number): number {
  const share = s.upgrades.reduce((sum, id) => (upgradeById(id)?.kind === "tap" ? sum + 0.01 : sum), 0);
  const base = (2 ** s.tapLevel) * (1 + shardBonus(s)) + forgeRate(s, now) * share;
  return now === undefined ? base : base * buffMult(s, "shower", now);
}

export const forgeTapCost = (level: number) => Math.ceil(60 * 9 ** level);

export function forgeCost(s: ForgeState, id: ForgeBuildingId, count = 1, owned = s.owned[id] ?? 0): number {
  const discount = has(s, "perks", "bargain") ? 0.9 : 1;
  return bulkCost(building(id).base * discount, FORGE_GROWTH, owned, count);
}

export function forgeSellValue(s: ForgeState, id: ForgeBuildingId, count = 1): number {
  const owned = s.owned[id] ?? 0;
  const n = Math.min(count, owned);
  return n ? Math.floor(forgeCost(s, id, n, owned - n) * SELL_BACK) : 0;
}

// ---------------------------------------------------------------- Actions

export function forgeTap(s: ForgeState, now: number, times = 1): ForgeState {
  const gain = forgeTapValue(s, now) * times;
  return { ...s, dust: s.dust + gain, total: s.total + gain, taps: s.taps + times };
}

export function forgeTick(s: ForgeState, seconds: number, now?: number): ForgeState {
  const rate = forgeRate(s, now);
  const gain = rate * seconds;
  const buffs = now === undefined ? s.buffs : activeBuffs(s, now);
  const bestRate = Math.max(s.bestRate, rate);
  if (!gain && buffs.length === s.buffs.length && bestRate === s.bestRate) return s;
  return { ...s, dust: s.dust + gain, total: s.total + gain, buffs, bestRate };
}

export function forgeBuy(s: ForgeState, id: ForgeBuildingId, count = 1): ForgeState | null {
  const cost = forgeCost(s, id, count);
  if (count < 1 || s.dust < cost) return null;
  return { ...s, dust: s.dust - cost, owned: { ...s.owned, [id]: (s.owned[id] ?? 0) + count } };
}

export function forgeSell(s: ForgeState, id: ForgeBuildingId, count = 1): ForgeState | null {
  const owned = s.owned[id] ?? 0;
  const n = Math.min(count, owned);
  if (!n) return null;
  return { ...s, dust: s.dust + forgeSellValue(s, id, n), owned: { ...s.owned, [id]: owned - n } };
}

export function forgeBuyTap(s: ForgeState): ForgeState | null {
  const cost = forgeTapCost(s.tapLevel);
  if (s.dust < cost) return null;
  return { ...s, dust: s.dust - cost, tapLevel: s.tapLevel + 1 };
}

// ---------------------------------------------------------------- Shooting stars

export type StarBonus =
  | { kind: "lucky"; amount: number; text: string }
  | { kind: BuffKind; mult: number; seconds: number; text: string };

/** What a caught shooting star does. */
export function rollStarBonus(s: ForgeState, rand: Rand = Math.random): StarBonus {
  const r = rand();
  const long = has(s, "perks", "charm") ? 2 : 1;
  if (r < 0.45) {
    const amount = Math.max(25, Math.min(s.dust * 0.2, forgeRate(s) * 600) + 25);
    return { kind: "lucky", amount, text: `Lucky catch! +${formatNum(amount)} stardust` };
  }
  if (r < 0.85) return { kind: "supernova", mult: 5, seconds: 60 * long, text: `Supernova! Stardust per second x5 for ${60 * long} seconds` };
  return { kind: "shower", mult: 50, seconds: 12 * long, text: `Star Shower! Taps x50 for ${12 * long} seconds` };
}

export function applyStarBonus(s: ForgeState, b: StarBonus, now: number): ForgeState {
  const caught = { ...s, stars: s.stars + 1 };
  if (b.kind === "lucky") return { ...caught, dust: s.dust + b.amount, total: s.total + b.amount };
  const others = activeBuffs(s, now).filter((x) => x.kind !== b.kind);
  return { ...caught, buffs: [...others, { kind: b.kind, mult: b.mult, until: now + b.seconds * 1000 }] };
}

/** Seconds until the next shooting star. */
export function nextStarDelay(s: ForgeState, rand: Rand = Math.random): number {
  return (45 + rand() * 60) / (has(s, "perks", "magnet") ? 2 : 1);
}

// ---------------------------------------------------------------- Offline

export function offlineEarnings(s: ForgeState, secondsAway: number): { seconds: number; gained: number } {
  const night = has(s, "perks", "nightshift");
  const seconds = Math.min(secondsAway, night ? 8 * 3600 : 2 * 3600) * (night ? 1 : 0.5);
  return { seconds, gained: forgeRate(s) * seconds };
}

// ---------------------------------------------------------------- Rebirth

/** Total shards earned for this much stardust made over all runs. */
export const shardsFor = (made: number) => Math.floor(Math.cbrt(Math.max(0, made) / 1e8));
export const pendingShards = (s: ForgeState) => Math.max(0, shardsFor(allTime(s)) - s.shards);

export function forgeRebirth(s: ForgeState): ForgeState {
  const head = has(s, "perks", "headstart");
  const keep = has(s, "perks", "keepsake");
  return {
    ...s,
    dust: 0,
    total: 0,
    lifetime: allTime(s),
    tapLevel: keep ? s.tapLevel : 0,
    owned: head ? { probe: 10, scope: 5 } : {},
    upgrades: keep ? s.upgrades.filter((u) => upgradeById(u)?.kind === "tap") : [],
    buffs: [],
    shards: s.shards + pendingShards(s),
    rebirths: s.rebirths + 1,
  };
}

// ---------------------------------------------------------------- Achievements

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  done: (s: ForgeState) => boolean;
}

const MADE = [
  [1e2, "First Sparkle"], [1e3, "Dust Bunny"], [1e4, "Pocket Galaxy"], [1e5, "Star Collector"], [1e6, "Millionaire Moon"],
  [1e7, "Stellar Saver"], [1e8, "Cosmic Hoard"], [1e9, "Billion Twinkles"], [1e10, "Nebula Banker"], [1e11, "Sky Tycoon"],
  [1e12, "Trillion Lights"], [1e13, "Universe Builder"], [1e14, "Big Bang Again"], [1e15, "Beyond Counting"],
] as const;
const RATES = [
  [1, "Steady Glow"], [10, "Warm Light"], [100, "Bright Beacon"], [1e3, "Lighthouse"], [1e4, "Sunrise"],
  [1e5, "Blazing Sun"], [1e6, "Supergiant"], [1e7, "Hypernova"], [1e8, "Galactic Core"],
] as const;
const TAPS = [[100, "Warm-Up"], [1000, "Busy Fingers"], [5000, "Tap Master"], [20000, "Tap Legend"]] as const;
const STARS = [[1, "Wish Granted"], [10, "Star Catcher"], [50, "Comet Whisperer"], [150, "Sky Watcher"]] as const;
const OWN = [1, 50, 100, 200];

export const ACHIEVEMENTS: Achievement[] = [
  ...MADE.map(([n, name]): Achievement => ({ id: `made-${n}`, name, desc: `Make ${formatNum(n)} stardust in total.`, done: (s) => allTime(s) >= n })),
  ...RATES.map(([n, name]): Achievement => ({ id: `rate-${n}`, name, desc: `Reach ${formatNum(n)} stardust per second.`, done: (s) => s.bestRate >= n })),
  ...TAPS.map(([n, name]): Achievement => ({ id: `taps-${n}`, name, desc: `Tap the star ${formatNum(n)} times.`, done: (s) => s.taps >= n })),
  ...STARS.map(([n, name]): Achievement => ({ id: `stars-${n}`, name, desc: `Catch ${n} shooting star${n > 1 ? "s" : ""}.`, done: (s) => s.stars >= n })),
  ...FORGE_BUILDINGS.flatMap((b) =>
    OWN.map((n): Achievement => ({
      id: `own-${b.id}-${n}`,
      name: n === 1 ? `First ${b.name}` : `${n} ${b.plural}`,
      desc: `Own ${n} ${n === 1 ? b.name : b.plural} at once.`,
      done: (s) => (s.owned[b.id] ?? 0) >= n,
    })),
  ),
  { id: "upgrades-10", name: "Tinkerer", desc: "Own 10 upgrades.", done: (s) => s.upgrades.length >= 10 },
  { id: "upgrades-30", name: "Engineer", desc: "Own 30 upgrades.", done: (s) => s.upgrades.length >= 30 },
  { id: "upgrades-60", name: "Inventor", desc: "Own 60 upgrades.", done: (s) => s.upgrades.length >= 60 },
  { id: "rebirth-1", name: "Born Again", desc: "Rebirth once.", done: (s) => s.rebirths >= 1 },
  { id: "rebirth-5", name: "Nine Lives", desc: "Rebirth 5 times.", done: (s) => s.rebirths >= 5 },
  { id: "rebirth-20", name: "Eternal Star", desc: "Rebirth 20 times.", done: (s) => s.rebirths >= 20 },
  { id: "perks-all", name: "Fully Charged", desc: "Own every perk.", done: (s) => PERKS.every((p) => s.perks.includes(p.id)) },
];

/** Marks newly earned achievements; returns the new state and what was just earned. */
export function checkAchievements(s: ForgeState): { state: ForgeState; earned: Achievement[] } {
  const earned = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.done(s));
  return earned.length ? { state: { ...s, achievements: [...s.achievements, ...earned.map((a) => a.id)] }, earned } : { state: s, earned };
}

// ---------------------------------------------------------------- News ticker

const NEWS_ALWAYS = [
  "Local astronomer spots unusually sparkly dust. Experts say: \"Keep tapping.\"",
  "Study finds students who take short game breaks remember more. Back to work soon!",
  "Moon officially declared \"still round\" after lengthy review.",
  "Comet seen doing homework on the way past Jupiter.",
  "Black hole reports losing its pencil again.",
  "Saturn's rings voted \"best accessory\" for the 4.5 billionth year in a row.",
  "Scientists confirm space is big. Like, really big.",
  "Mars rover sends back photo of a rock. Crowd goes wild.",
];
const NEWS_BY_LEVEL: Array<[(s: ForgeState) => boolean, string]> = [
  [(s) => (s.owned.probe ?? 0) >= 10, "Space Probes form a club. First meeting: \"Is anyone out there?\""],
  [(s) => (s.owned.scope ?? 0) >= 10, "Telescope owners complain of neck pain from looking up all day."],
  [(s) => (s.owned.moon ?? 0) >= 1, "First Moon Base opens. Reviews mention \"great view, no air.\""],
  [(s) => (s.owned.mine ?? 0) >= 1, "Comet miners strike it rich, also strike a lot of ice."],
  [(s) => (s.owned.gate ?? 0) >= 1, "Wormhole Gate opens. Commute times drop to negative four minutes."],
  [(s) => (s.owned.sphere ?? 0) >= 1, "Dyson Sphere completed. Sun asks for some privacy."],
  [(s) => s.rebirths >= 1, "Star reborn in a burst of nebula shards. Says it feels \"refreshed.\""],
  [(s) => allTime(s) >= 1e9, "Stardust prices crash as one forge floods the galaxy market."],
];

export function newsFor(s: ForgeState, rand: Rand = Math.random): string {
  const pool = [...NEWS_ALWAYS, ...NEWS_BY_LEVEL.filter(([ok]) => ok(s)).map(([, t]) => t)];
  return pool[Math.floor(rand() * pool.length)];
}

// ---------------------------------------------------------------- Save codes

/** A copy-and-paste save code (base64 JSON). */
export function exportSave(s: ForgeState): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ g: "star-forge", v: 1, s }));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function importSave(code: string): ForgeState | null {
  try {
    const bin = atob(code.trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes)) as { g?: string; s?: Partial<ForgeState> };
    if (data.g !== "star-forge" || !data.s || typeof data.s.dust !== "number") return null;
    return { ...FORGE_START, ...data.s, buffs: [] };
  } catch {
    return null;
  }
}
