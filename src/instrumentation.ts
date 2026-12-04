/**
 * Runs once when the Next.js server starts: warm up the Helper registry so
 * model lists (and startup health checks) are ready before the first visitor.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Cloudflare Workers can't make network requests outside a request, so the
  // registry loads on the first visit there instead.
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") return;
  const { ensureLoaded } = await import("@/lib/server/registry");
  // Don't block server start-up on slow providers.
  void ensureLoaded(0).catch((e) => console.warn("[helpers] warm-up failed:", e));
}
