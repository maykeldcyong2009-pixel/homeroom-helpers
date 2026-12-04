/**
 * Optional cache shared by every server instance.
 *
 * On Cloudflare Workers, each instance starts with empty memory, so without
 * this every cold start would re-download the model lists and re-run the
 * startup health checks (using up free quota). When a Workers KV namespace is
 * bound as `HH_CACHE` (see wrangler.jsonc), we keep those results there.
 * On a normal Node server there's no binding and these calls do nothing.
 */

interface KVLike {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

async function getKV(): Promise<KVLike | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    return (env.HH_CACHE as KVLike | undefined) ?? null;
  } catch {
    return null; // not running on Workers
  }
}

export async function sharedGet<T>(key: string): Promise<T | null> {
  const kv = await getKV();
  if (!kv) return null;
  try {
    return (await kv.get(key, "json")) as T | null;
  } catch (e) {
    console.warn("[cache] read failed:", e);
    return null;
  }
}

export async function sharedPut(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const kv = await getKV();
  if (!kv) return;
  try {
    // KV's minimum TTL is 60 seconds.
    await kv.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, Math.round(ttlSeconds)) });
  } catch (e) {
    console.warn("[cache] write failed:", e);
  }
}
