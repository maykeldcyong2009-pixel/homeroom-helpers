/**
 * Cerebras adapter (cloud.cerebras.ai): extremely fast answers on a free tier
 * with daily token limits. OpenAI-compatible; get a key at cloud.cerebras.ai.
 */
import { createOpenAICompatAdapter } from "./openaiCompat";
import type { ModelInfo } from "./types";

export const cerebrasAdapter = createOpenAICompatAdapter({
  id: "cerebras",
  label: "Cerebras",
  keyEnv: "CEREBRAS_API_KEY",
  baseUrl: () => process.env.CEREBRAS_BASE_URL?.trim() || "https://api.cerebras.ai/v1",
  mapModels(json) {
    const data = (json as { data?: Array<{ id?: string }> })?.data ?? [];
    return data
      .filter((m): m is { id: string } => typeof m.id === "string")
      .map<ModelInfo>((m) => ({ provider: "cerebras", id: m.id }));
  },
});
