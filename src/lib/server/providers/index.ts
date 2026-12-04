import type { ProviderId } from "@/lib/shared/types";
import { cerebrasAdapter } from "./cerebras";
import { geminiAdapter } from "./gemini";
import { groqAdapter } from "./groq";
import { nvidiaAdapter } from "./nvidia";
import { openrouterAdapter } from "./openrouter";
import { workersaiAdapter } from "./workersai";
import type { ProviderAdapter } from "./types";

/** All provider adapters, keyed by id. Add a new provider here. */
export const PROVIDERS: Record<ProviderId, ProviderAdapter> = {
  nvidia: nvidiaAdapter,
  openrouter: openrouterAdapter,
  gemini: geminiAdapter,
  workersai: workersaiAdapter,
  groq: groqAdapter,
  cerebras: cerebrasAdapter,
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export * from "./types";
