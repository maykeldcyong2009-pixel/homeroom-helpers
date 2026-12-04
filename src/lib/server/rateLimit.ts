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
