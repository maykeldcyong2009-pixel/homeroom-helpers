/**
 * "Try another Helper" suggestions when one is busy or broken.
 * Scores every free Helper by how close it is to the one that failed.
 */
import { providerGlobMatch } from "./config";
import type { ServerHelper } from "./registry";
import { isProviderBusy } from "./status";

export function suggestSimilar(
  failed: Pick<ServerHelper, "id" | "provider" | "family" | "tags" | "speed" | "classroom" | "backups"> | undefined,
  helpers: ServerHelper[],
  opts: { needVision?: boolean; limit?: number } = {},
): string[] {
  const providerDown = failed ? isProviderBusy(failed.provider) : false;
  const scored = helpers
    .filter((h) => h.status === "free" && h.id !== failed?.id)
    .filter((h) => !opts.needVision || h.vision)
    .filter((h) => !(providerDown && failed && h.provider === failed.provider))
    .map((h) => {
      let score = h.featured ? 4 : 0;
      if (failed) {
        // Admin-chosen backups win (e.g. NVIDIA Nemotron -> OpenRouter Nemotron ":free").
        if (failed.backups.some((spec) => providerGlobMatch(spec, h.provider, h.modelId))) score += 100;
        if (h.family === failed.family && h.family !== "other") score += h.provider !== failed.provider ? 40 : 20;
        score += h.tags.filter((t) => failed.tags.includes(t)).length * 10;
        if (h.speed === failed.speed) score += 5;
        if (h.classroom === failed.classroom) score += 3;
      }
      return { id: h.id, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, opts.limit ?? 3).map((s) => s.id);
}
