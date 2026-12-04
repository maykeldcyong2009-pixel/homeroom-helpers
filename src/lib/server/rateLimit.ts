/**
 * Tiny per-visitor rate limiter (sliding one-minute window, in memory).
 * Protects your free API quotas from one runaway tab or script.
 * For multi-server deployments, swap this for a shared store (e.g. Redis).
 */
const g = globalThis as unknown as { __hhHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__hhHits ??= new Map());

export function visitorKey(req: Request): string {
  // Cloudflare tells us the real visitor IP directly.
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf;
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}

/** Returns true if the request is allowed. `cost` lets compare mode count once per Helper. */
export function allowRequest(key: string, perMinute: number, cost = 1): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length + cost > perMinute) {
    hits.set(key, recent);
    return false;
  }
  for (let i = 0; i < cost; i++) recent.push(now);
  hits.set(key, recent);
  // Occasional cleanup so the map doesn't grow forever.
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k);
  }
  return true;
}

/**
 * Cloudflare's rate limiter (the `ratelimits` bindings in wrangler.jsonc) is
 * shared by every copy of the Worker in a Cloudflare location, so a script
 * can't get around it by hitting a fresh instance. Off Workers, or if the
 * binding is missing, this falls back to the in-memory limiter above.
 */
interface RateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

export type LimitName = "CHAT_LIMIT" | "API_LIMIT" | "SEARCH_LIMIT";

async function binding(name: LimitName): Promise<RateLimiter | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    const b = env[name] as RateLimiter | undefined;
    return b && typeof b.limit === "function" ? b : null;
  } catch {
    return null;
  }
}

/** Both limiters must agree: the local one (exact) and Cloudflare's shared one. */
export async function allowShared(name: LimitName, req: Request, perMinute: number): Promise<boolean> {
  const who = visitorKey(req);
  if (!allowRequest(`${name}:${who}`, perMinute)) return false;
  const b = await binding(name);
  if (!b) return true;
  try {
    return (await b.limit({ key: who })).success;
  } catch {
    return true; // never lock everyone out because the limiter had a hiccup
  }
}
