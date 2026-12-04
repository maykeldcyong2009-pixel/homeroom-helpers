/**
 * Groq adapter (console.groq.com): very fast answers on a free tier with
 * per-model rate limits. OpenAI-compatible; get a key at console.groq.com/keys.
 * The model list also has speech and safety models, which helpers.json hides.
 */
import { createOpenAICompatAdapter } from "./openaiCompat";
import type { ModelInfo } from "./types";

export const groqAdapter = createOpenAICompatAdapter({
  id: "groq",
  label: "Groq",
  keyEnv: "GROQ_API_KEY",
  baseUrl: () => process.env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1",
  mapModels(json) {
    const data = (json as { data?: Array<{ id?: string; active?: boolean }> })?.data ?? [];
    return data
      .filter((m): m is { id: string; active?: boolean } => typeof m.id === "string" && m.active !== false)
      .map<ModelInfo>((m) => ({ provider: "groq", id: m.id }));
  },
});
