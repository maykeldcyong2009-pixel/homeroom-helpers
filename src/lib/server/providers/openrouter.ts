/**
 * OpenRouter adapter (DeepSeek and lots of other free models).
 *
 * We read https://openrouter.ai/api/v1/models and keep every model whose id
 * ends in ":free". The special router "openrouter/free" (which picks a random
 * free model) is added from helpers.json with "assumeAvailable": true.
 */
import { createOpenAICompatAdapter } from "./openaiCompat";
import type { ModelInfo } from "./types";

interface OpenRouterModel {
  id?: string;
  name?: string;
  architecture?: { input_modalities?: string[]; modality?: string };
  supported_parameters?: string[];
}

export const openrouterAdapter = createOpenAICompatAdapter({
  id: "openrouter",
  label: "OpenRouter",
  keyEnv: "OPENROUTER_API_KEY",
  baseUrl: () => process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
  listNeedsKey: false,
  // OpenRouter asks apps to identify themselves; this is just the app name.
  extraHeaders: () => ({
    "X-Title": "Homeroom Helpers",
    ...(process.env.SITE_URL ? { "HTTP-Referer": process.env.SITE_URL } : {}),
  }),
  mapModels(json) {
    const data = (json as { data?: OpenRouterModel[] })?.data ?? [];
    return data
      .filter((m): m is OpenRouterModel & { id: string } => typeof m.id === "string" && m.id.endsWith(":free"))
      // Only keep models that answer in text (skip image/audio generators).
      .filter((m) => {
        const modality = m.architecture?.modality ?? "";
        return !modality.includes("->") || modality.split("->")[1].includes("text");
      })
      .map<ModelInfo>((m) => {
        const inputs = m.architecture?.input_modalities ?? [];
        return {
          provider: "openrouter",
          id: m.id,
          name: m.name,
          vision: inputs.includes("image") || (m.architecture?.modality ?? "").startsWith("text+image"),
          thinks: m.supported_parameters?.includes("reasoning") || undefined,
        };
      });
  },
});
