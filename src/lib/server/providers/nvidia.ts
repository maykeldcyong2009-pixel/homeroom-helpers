/**
 * NVIDIA (build.nvidia.com) adapter.
 *
 * integrate.api.nvidia.com/v1/models returns every hosted endpoint your key can
 * call; on the free developer tier these are the models labelled
 * "Free Endpoint" on build.nvidia.com. The list also contains embedding,
 * reranking and safety models, which helpers.json hides by pattern.
 */
import { createOpenAICompatAdapter } from "./openaiCompat";
import type { ModelInfo } from "./types";

export const nvidiaAdapter = createOpenAICompatAdapter({
  id: "nvidia",
  label: "NVIDIA",
  keyEnv: "NVIDIA_API_KEY",
  baseUrl: () => process.env.NVIDIA_BASE_URL?.trim() || "https://integrate.api.nvidia.com/v1",
  mapModels(json) {
    const data = (json as { data?: Array<{ id?: string }> })?.data ?? [];
    return data
      .filter((m): m is { id: string } => typeof m.id === "string")
      .map<ModelInfo>((m) => ({ provider: "nvidia", id: m.id }));
  },
});
