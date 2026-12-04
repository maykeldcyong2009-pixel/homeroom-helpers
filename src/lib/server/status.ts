/**
 * In-memory health board for Helpers.
 *
 *  - "busy":   hit a rate limit (429). Still listed, tagged Busy, until the cooldown ends.
 *  - "hidden": returned a real error (model gone, no free quota). Removed from
 *              the list until the cooldown ends, then given another chance.
 *
 * Keys are either a helper key ("nvidia:model-id") or a whole provider
 * ("nvidia:*") when the provider's rate limit is shared by all its models.
 */
import type { ProviderId } from "@/lib/shared/types";

type Entry = { state: "busy" | "hidden"; until: number; reason: string };

// Survive Next.js dev hot-reloads by parking the map on globalThis.
const g = globalThis as unknown as { __hhStatus?: Map<string, Entry> };
const board: Map<string, Entry> = (g.__hhStatus ??= new Map());

export const modelKey = (provider: ProviderId, modelId: string) => `${provider}:${modelId}`;
const providerKey = (provider: ProviderId) => `${provider}:*`;

function live(key: string): Entry | undefined {
  const e = board.get(key);
  if (e && e.until <= Date.now()) {
    board.delete(key);
    return undefined;
  }
  return e;
}

export function markBusy(provider: ProviderId, modelId: string, seconds: number, wholeProvider: boolean, reason: string) {
  const key = wholeProvider ? providerKey(provider) : modelKey(provider, modelId);
  const until = Date.now() + Math.max(5, seconds) * 1000;
  const current = live(key);
  if (!current || current.until < until) board.set(key, { state: "busy", until, reason });
}

export function markHidden(provider: ProviderId, modelId: string, minutes: number, reason: string) {
  board.set(modelKey(provider, modelId), { state: "hidden", until: Date.now() + minutes * 60_000, reason });
}

/** Hidden Helpers of one provider (saved to the shared cache after health checks). */
export function hiddenEntries(provider: ProviderId): Array<{ modelId: string; until: number; reason: string }> {
  const out: Array<{ modelId: string; until: number; reason: string }> = [];
  const prefix = `${provider}:`;
  for (const [key, e] of board) {
    if (key.startsWith(prefix) && !key.endsWith(":*") && e.state === "hidden" && e.until > Date.now()) {
      out.push({ modelId: key.slice(prefix.length), until: e.until, reason: e.reason });
    }
  }
  return out;
}

/** Restore a hidden Helper from the shared cache. */
export function restoreHidden(provider: ProviderId, modelId: string, until: number, reason: string) {
  if (until > Date.now()) board.set(modelKey(provider, modelId), { state: "hidden", until, reason });
}

export function markHealthy(provider: ProviderId, modelId: string) {
  board.delete(modelKey(provider, modelId));
}

/** Current status for a model: hidden beats busy beats free. */
export function statusOf(provider: ProviderId, modelId: string): { state: "free" | "busy" | "hidden"; until?: number } {
  const own = live(modelKey(provider, modelId));
  if (own?.state === "hidden") return { state: "hidden", until: own.until };
  const prov = live(providerKey(provider));
  const busy = [own, prov].filter((e): e is Entry => e?.state === "busy");
  if (busy.length) return { state: "busy", until: Math.max(...busy.map((e) => e.until)) };
  return { state: "free" };
}

export function isProviderBusy(provider: ProviderId): boolean {
  return live(providerKey(provider))?.state === "busy";
}
