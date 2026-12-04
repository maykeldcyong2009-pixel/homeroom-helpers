import type { ChatMessage, ProviderId } from "@/lib/shared/types";

/** A model as reported by a provider's "list models" endpoint. */
export interface ModelInfo {
  provider: ProviderId;
  /** The provider's real model id, e.g. "deepseek/deepseek-r1:free". Server-only. */
  id: string;
  /** Human name if the provider gives one (OpenRouter, Gemini). */
  name?: string;
  /** Known image support (undefined = unknown, use heuristics). */
  vision?: boolean;
  /** Provider says the model streams "thinking" text. */
  thinks?: boolean;
}

/** Normalized pieces of a streamed reply. */
export type ChatChunk = { type: "delta" | "thinking"; text: string };

export interface StreamChatOptions {
  model: string;
  messages: ChatMessage[];
  system: string;
  maxTokens: number;
  signal?: AbortSignal;
}

/**
 * Every provider adapter implements this tiny interface, so the rest of the
 * app never cares whether it is talking to an OpenAI-style API or Gemini.
 */
export interface ProviderAdapter {
  id: ProviderId;
  /** Display name, e.g. "NVIDIA". */
  label: string;
  /** Name of the env var holding the key (for friendly setup notes). */
  keyEnv: string;
  /** Setup hint shown when the provider isn't configured (defaults to "Add <keyEnv>…"). */
  setupNote?: string;
  isConfigured(): boolean;
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  streamChat(opts: StreamChatOptions): AsyncGenerator<ChatChunk>;
  /** Cheap "are you there?" request. Throws ProviderError on failure. */
  probe(model: string, signal?: AbortSignal): Promise<void>;
}

export type ProviderErrorKind =
  | "rate_limit" // 429: on a break, try again later
  | "quota_zero" // no free quota for this model at all -> hide it
  | "not_found" // model gone / not enabled -> hide it
  | "auth" // bad or missing key
  | "bad_request" // probably our request (e.g. image too big)
  | "server"; // provider hiccup (5xx, timeouts)

/** Error thrown by adapters with enough detail to decide Busy vs hidden. */
export class ProviderError extends Error {
  constructor(
    public kind: ProviderErrorKind,
    message: string,
    public status = 0,
    /** Seconds until the rate limit resets, when the provider tells us. */
    public retryAfterSec?: number,
    /** True when the limit applies to the whole provider/key, not just one model. */
    public providerWide = false,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
