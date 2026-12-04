/**
 * The Helper registry: the heart of the server.
 *
 * 1. Loads each provider's model list (cached, refreshed every `refreshMinutes`).
 * 2. Merges it with helpers.json (featured Helpers, renames, hides, classrooms).
 * 3. Optionally probes featured Helpers so broken ones are hidden from the start.
 * 4. Adds live Free / Busy status from the health board (status.ts).
 */
import type { ClassroomDTO, HelperDTO, HelpersResponse, ProviderId, ProviderSummary } from "@/lib/shared/types";
import { asArray, getConfig, globMatch, providerGlobMatch, type AppConfig, type HelperEntry } from "./config";
import {
  familyOf, guessEmoji, guessSpecialty, guessSpeed, guessTags, guessVision, prettyName, scrubVisible, stableId,
} from "./heuristics";
import { PROVIDER_IDS, PROVIDERS, ProviderError, type ModelInfo } from "./providers";
import { sharedGet, sharedPut } from "./sharedCache";
import { hiddenEntries, markBusy, markHidden, restoreHidden, statusOf } from "./status";

/** A Helper with its server-only details (real model id etc.). */
export interface ServerHelper extends HelperDTO {
  modelId: string;
  family: string;
  backups: string[];
  persona?: string;
  /** Position in helpers.json (featured order); Infinity for auto-discovered. */
  configOrder: number;
}

interface ProviderState {
  models: ModelInfo[];
  fetchedAt: number;
  error?: string;
  loading?: Promise<void>;
  /** When `loading` started (a load that never settles is treated as dead). */
  loadingSince?: number;
  /** When featured Helpers were last probed. */
  probedAt?: number;
}

// Keep state on globalThis so `next dev` hot reloads don't refetch everything.
const g = globalThis as unknown as { __hhRegistry?: Map<ProviderId, ProviderState> };
const state: Map<ProviderId, ProviderState> = (g.__hhRegistry ??= new Map());

/* ------------------------------------------------------------------ */
/* Loading model lists                                                 */
/* ------------------------------------------------------------------ */

/** What we keep in the shared cache for each provider. */
interface CachedProvider {
  models: ModelInfo[];
  fetchedAt: number;
  hidden: Array<{ modelId: string; until: number; reason: string }>;
}

async function loadProvider(id: ProviderId, config: AppConfig): Promise<void> {
  const adapter = PROVIDERS[id];
  const s = state.get(id)!;
  const maxAge = config.settings.refreshMinutes * 60_000;

  // 1) Another instance may have loaded (and health-checked) this list recently.
  const cached = await sharedGet<CachedProvider>(`models:${id}`);
  if (cached && Date.now() - cached.fetchedAt < maxAge && cached.models.length) {
    s.models = cached.models;
    s.fetchedAt = cached.fetchedAt;
    s.error = undefined;
    for (const h of cached.hidden) restoreHidden(id, h.modelId, h.until, h.reason);
    return;
  }

  // 2) Otherwise ask the provider.
  try {
    s.models = await adapter.listModels();
    s.error = undefined;
    s.fetchedAt = Date.now();
    console.log(`[helpers] ${adapter.label}: ${s.models.length} models listed`);
  } catch (e) {
    // Keep the previous list (if any) so one hiccup doesn't empty a classroom,
    // and try again in about a minute instead of waiting a full refresh period.
    s.error = e instanceof Error ? e.message : String(e);
    s.fetchedAt = Date.now() - maxAge + 60_000;
    console.warn(`[helpers] ${adapter.label}: could not list models: ${s.error}`);
    return;
  }
  await probeProvider(id, config);
  await sharedPut(
    `models:${id}`,
    { models: s.models, fetchedAt: s.fetchedAt, hidden: hiddenEntries(id) } satisfies CachedProvider,
    maxAge / 1000,
  );
}

/**
 * Make sure every configured provider has a model list. The first load is
 * awaited (up to `waitMs`); later refreshes happen in the background.
 */
export async function ensureLoaded(waitMs = 15_000): Promise<void> {
  const config = getConfig();
  const maxAge = config.settings.refreshMinutes * 60_000;
  const firstLoads: Promise<void>[] = [];

  for (const id of PROVIDER_IDS) {
    if (!PROVIDERS[id].isConfigured()) continue;
    let s = state.get(id);
    if (!s) {
      s = { models: [], fetchedAt: 0 };
      state.set(id, s);
    }
    const isFirst = s.fetchedAt === 0;
    // On Workers, background work can be cancelled after a response is sent,
    // leaving a promise that never settles. Treat a load older than 90s as dead.
    const stuck = s.loading && Date.now() - (s.loadingSince ?? 0) > 90_000;
    if (Date.now() - s.fetchedAt > maxAge && (!s.loading || stuck)) {
      const entry = s;
      const p = loadProvider(id, config).finally(() => {
        if (entry.loading === p) entry.loading = undefined;
      });
      entry.loading = p;
      entry.loadingSince = Date.now();
    }
    if (isFirst && s.loading) firstLoads.push(s.loading);
  }
  if (firstLoads.length) {
    await Promise.race([Promise.allSettled(firstLoads), new Promise((r) => setTimeout(r, waitMs))]);
  }
}

/* ------------------------------------------------------------------ */
/* Startup probes                                                      */
/* ------------------------------------------------------------------ */

async function probeProvider(id: ProviderId, config: AppConfig) {
  const mode = config.settings.probeOnStartup[id] ?? "none";
  if (mode === "none") return;
  const s = state.get(id);
  if (!s || s.models.length === 0) return;
  s.probedAt = Date.now();

  const targets = buildAll(config).filter((h) => h.provider === id && (mode === "all" || h.featured));
  const minutes = config.settings.hiddenAfterErrorMinutes;
  // Probe two at a time to stay friendly with free-tier rate limits.
  const queue = [...targets];
  const worker = async () => {
    for (let h = queue.shift(); h; h = queue.shift()) {
      try {
        await PROVIDERS[id].probe(h.modelId);
      } catch (e) {
        recordFailure(h, e, config, minutes);
      }
    }
  };
  await Promise.all([worker(), worker()]);
}

/** Turn an adapter error into Busy (429) or hidden (anything else). */
export function recordFailure(h: { provider: ProviderId; modelId: string }, e: unknown, config: AppConfig, hideMinutes?: number) {
  if (!(e instanceof ProviderError)) return;
  const scope = config.settings.rateLimitScope[h.provider] ?? "model";
  if (e.kind === "rate_limit") {
    markBusy(h.provider, h.modelId, e.retryAfterSec ?? config.settings.busyCooldownSeconds, scope === "provider" || e.providerWide, e.message);
  } else if (e.kind === "server" || e.kind === "bad_request") {
    // Probably temporary (or our request's fault): a short break, not hidden.
    markBusy(h.provider, h.modelId, 30, false, e.message);
  } else {
    markHidden(h.provider, h.modelId, hideMinutes ?? config.settings.hiddenAfterErrorMinutes, e.message);
    console.warn(`[helpers] hiding ${h.provider}:${h.modelId} (${e.kind}): ${e.message}`);
  }
}

/* ------------------------------------------------------------------ */
/* Merging models with helpers.json                                    */
/* ------------------------------------------------------------------ */

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** Pick the model a helpers.json entry refers to. */
function resolveEntry(entry: HelperEntry, models: ModelInfo[], claimed: Set<string>): ModelInfo | undefined {
  const free = models.filter((m) => !claimed.has(m.id));
  if (entry.model) {
    const want = entry.model.toLowerCase();
    const exact = free.find((m) => m.id.toLowerCase() === want);
    if (exact) return exact;
    // "mistral-nemotron" should match "mistralai/mistral-nemotron".
    const suffix = free.find((m) => m.id.toLowerCase().endsWith("/" + want));
    if (suffix) return suffix;
  }
  for (const pattern of asArray(entry.match)) {
    const hits = free.filter((m) => globMatch(pattern, m.id));
    if (hits.length) {
      // Prefer stable names over previews/experiments, then the shortest id.
      const score = (id: string) => (/(preview|exp|beta)/i.test(id) ? 1000 : 0) + id.length;
      return hits.sort((a, b) => score(a.id) - score(b.id))[0];
    }
  }
  return undefined;
}

function classroomFor(config: AppConfig, provider: ProviderId, modelId: string, entry?: HelperEntry): string {
  const valid = new Set(config.classrooms.map((c) => c.id));
  if (entry?.classroom && valid.has(entry.classroom)) return entry.classroom;
  for (const rule of config.classroomRules) {
    if (rule.provider !== provider) continue;
    const globs = asArray(rule.match);
    if (globs.length === 0 || globs.some((p) => globMatch(p, modelId))) {
      if (valid.has(rule.classroom)) return rule.classroom;
    }
  }
  return valid.has("more") ? "more" : config.classrooms[0]?.id ?? "more";
}

function makeHelper(config: AppConfig, model: ModelInfo, entry: HelperEntry | undefined, order: number): ServerHelper {
  const vision = entry?.vision ?? guessVision(model);
  const speed = entry?.speed ?? guessSpeed(model.id);
  // Start from configured tags (or guesses), then keep "vision"/"fast" in sync with the badges.
  const tags = new Set(entry?.tags ?? guessTags(model, vision, speed));
  if (vision) tags.add("vision"); else tags.delete("vision");
  if (speed === "fast") tags.add("fast"); else tags.delete("fast");
  const tagList = [...tags];

  const realName = scrubVisible(entry?.realName ?? prettyName(model));
  return {
    id: "", // assigned later (needs uniqueness check)
    provider: model.provider,
    modelId: model.id,
    nickname: scrubVisible(entry?.nickname ?? realName),
    realName,
    emoji: entry?.emoji ?? guessEmoji(model.id),
    specialty: scrubVisible(entry?.specialty ?? guessSpecialty(tagList)),
    speed,
    vision,
    tags: tagList,
    classroom: classroomFor(config, model.provider, model.id, entry),
    featured: entry?.featured ?? false,
    status: "free",
    family: familyOf(model.id),
    backups: entry?.backups ?? [],
    persona: entry?.persona,
    configOrder: order,
  };
}

/** Every Helper we could show (before health filtering). */
function buildAll(config: AppConfig): ServerHelper[] {
  const out: ServerHelper[] = [];
  for (const provider of PROVIDER_IDS) {
    if (!PROVIDERS[provider].isConfigured()) continue;
    const models = state.get(provider)?.models ?? [];
    const claimed = new Set<string>();

    // 1) Helpers listed in helpers.json, in file order.
    config.helpers.forEach((entry, index) => {
      if (entry.provider !== provider) return;
      let model = resolveEntry(entry, models, claimed);
      if (!model && entry.assumeAvailable && entry.model && models.length > 0) {
        model = { provider, id: entry.model };
      }
      if (!model) return; // not offered right now -> not shown
      claimed.add(model.id);
      if (entry.hidden) return;
      out.push(makeHelper(config, model, entry, index));
    });

    // 2) Everything else the provider lists (unless hidden by pattern).
    if (config.settings.autoDiscover[provider] !== false) {
      for (const model of models) {
        if (claimed.has(model.id)) continue;
        if (config.hide.some((spec) => providerGlobMatch(spec, provider, model.id))) continue;
        out.push(makeHelper(config, model, undefined, Infinity));
      }
    }
  }

  // Give every Helper a short, URL-safe id that hides the real model id.
  const used = new Set<string>();
  for (const h of out) {
    let id = h.configOrder !== Infinity && h.nickname ? slugify(h.nickname) : stableId(h.provider, h.modelId);
    if (!id || used.has(id)) id = stableId(h.provider, h.modelId);
    used.add(id);
    h.id = id;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** Visible Helpers (hidden ones removed), sorted by classroom then config order. */
export async function getHelpers(): Promise<ServerHelper[]> {
  await ensureLoaded();
  const config = getConfig();
  const roomOrder = new Map(config.classrooms.map((c, i) => [c.id, i]));
  const helpers: ServerHelper[] = [];
  for (const h of buildAll(config)) {
    const st = statusOf(h.provider, h.modelId);
    if (st.state === "hidden") continue;
    helpers.push({ ...h, status: st.state, busyUntil: st.until });
  }
  return helpers.sort(
    (a, b) =>
      (roomOrder.get(a.classroom) ?? 99) - (roomOrder.get(b.classroom) ?? 99) ||
      a.configOrder - b.configOrder ||
      a.nickname.localeCompare(b.nickname),
  );
}

export async function findHelper(id: string): Promise<ServerHelper | undefined> {
  return (await getHelpers()).find((h) => h.id === id);
}

/** Strip server-only fields before sending to the browser. */
export function toDTO(h: ServerHelper): HelperDTO {
  return {
    id: h.id, provider: h.provider, nickname: h.nickname, realName: h.realName, emoji: h.emoji,
    specialty: h.specialty, speed: h.speed, vision: h.vision, tags: h.tags, classroom: h.classroom,
    featured: h.featured, status: h.status, busyUntil: h.busyUntil,
  };
}

export async function getHelpersResponse(): Promise<HelpersResponse> {
  const helpers = await getHelpers();
  const config = getConfig();
  const providers: ProviderSummary[] = PROVIDER_IDS.map((id) => {
    const adapter = PROVIDERS[id];
    const s = state.get(id);
    const count = helpers.filter((h) => h.provider === id).length;
    let note: string | undefined;
    if (!adapter.isConfigured()) note = adapter.setupNote ?? `Add ${adapter.keyEnv} to .env to open these Helpers.`;
    else if (s?.error && !s.models.length) note = `Couldn't reach ${adapter.label} right now.`;
    return { id, name: adapter.label, ready: adapter.isConfigured() && !!s?.models.length, note, helperCount: count };
  });
  const classrooms: ClassroomDTO[] = config.classrooms.map((c) => ({
    id: c.id, name: scrubVisible(c.name), emoji: c.emoji, blurb: scrubVisible(c.blurb ?? ""),
  }));
  return { classrooms, helpers: helpers.map(toDTO), providers, updatedAt: Date.now() };
}
