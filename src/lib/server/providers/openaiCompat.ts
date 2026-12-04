/**
 * Adapter factory for OpenAI-compatible chat APIs (NVIDIA, OpenRouter, Groq,
 * Cerebras and Cloudflare Workers AI all speak this format). Each provider
 * passes its base URL, key and a function that turns its "/models" response
 * into ModelInfo objects.
 */
import type { ChatMessage, ProviderId } from "@/lib/shared/types";
import { networkError, readSSE, toProviderError, withTimeout, classifyError } from "./http";
import { ProviderError, type ChatChunk, type ModelInfo, type ProviderAdapter, type StreamChatOptions } from "./types";

interface OpenAICompatConfig {
  id: ProviderId;
  label: string;
  keyEnv: string;
  baseUrl: () => string;
  /** Extra headers (OpenRouter likes an app name). */
  extraHeaders?: () => Record<string, string>;
  /** Convert the raw `/models` JSON into ModelInfo[]. */
  mapModels: (json: unknown) => ModelInfo[];
  /** Whether /models needs the key (OpenRouter's list is public). */
  listNeedsKey?: boolean;
  /** Override "is this provider set up?" (default: the key env var is set). */
  isConfigured?: () => boolean;
  /**
   * Send requests some other way than global fetch (Workers AI goes through
   * its binding). Receives the full URL (baseUrl + path) and fetch options.
   */
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
}

type OpenAIContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

/** Our ChatMessage -> OpenAI message (each picture becomes an image_url part). */
export function toOpenAIMessages(system: string, messages: ChatMessage[]) {
  const out: Array<{ role: string; content: OpenAIContent }> = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user" && m.images?.length) {
      out.push({
        role: "user",
        content: [
          { type: "text", text: m.content || "Please look at this picture." },
          ...m.images.map((url) => ({ type: "image_url" as const, image_url: { url } })),
        ],
      });
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  return out;
}

/** Turn an OpenAI-style SSE stream into answer / thinking chunks. */
export async function* parseOpenAIStream(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatChunk> {
  for await (const data of readSSE(body)) {
    let json: {
      error?: { message?: string; code?: number | string };
      response?: string | null;
      choices?: Array<{ delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null } }>;
    };
    try {
      json = JSON.parse(data);
    } catch {
      continue; // ignore keep-alive junk
    }
    // OpenRouter can report errors *inside* a 200 stream.
    if (json.error) {
      const status = Number(json.error.code) || 500;
      throw classifyError(status, json.error.message ?? "Stream error");
    }
    const delta = json.choices?.[0]?.delta;
    if (!delta) {
      // Older Workers AI models stream { response: "..." } instead.
      if (typeof json.response === "string" && json.response) yield { type: "delta", text: json.response };
      continue;
    }
    const thinking = delta.reasoning_content ?? delta.reasoning;
    if (thinking) yield { type: "thinking", text: thinking };
    if (delta.content) yield { type: "delta", text: delta.content };
  }
}

export function createOpenAICompatAdapter(cfg: OpenAICompatConfig): ProviderAdapter {
  const key = () => process.env[cfg.keyEnv]?.trim() ?? "";
  const send = cfg.fetcher ?? ((url: string, init: RequestInit) => fetch(url, init));

  const headers = (): Record<string, string> => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${key()}`,
    ...(cfg.extraHeaders?.() ?? {}),
  });

  return {
    id: cfg.id,
    label: cfg.label,
    keyEnv: cfg.keyEnv,

    isConfigured: cfg.isConfigured ?? (() => key().length > 0),

    async listModels(signal) {
      let res: Response;
      try {
        res = await send(`${cfg.baseUrl()}/models`, {
          headers: cfg.listNeedsKey === false ? {} : headers(),
          signal: withTimeout(15_000, signal),
          cache: "no-store",
        });
      } catch (e) {
        throw networkError(e);
      }
      if (!res.ok) throw await toProviderError(res);
      return cfg.mapModels(await res.json());
    },

    async *streamChat({ model, messages, system, maxTokens, signal }: StreamChatOptions): AsyncGenerator<ChatChunk> {
      let res: Response;
      try {
        res = await send(`${cfg.baseUrl()}/chat/completions`, {
          method: "POST",
          headers: { ...headers(), Accept: "text/event-stream" },
          body: JSON.stringify({
            model,
            messages: toOpenAIMessages(system, messages),
            stream: true,
            max_tokens: maxTokens,
          }),
          // Generous timeout: deep-thinking models can be slow to start.
          signal: withTimeout(180_000, signal),
          cache: "no-store",
        });
      } catch (e) {
        throw networkError(e);
      }
      if (!res.ok || !res.body) throw await toProviderError(res);
      yield* parseOpenAIStream(res.body);
    },

    async probe(model, signal) {
      let res: Response;
      try {
        res = await send(`${cfg.baseUrl()}/chat/completions`, {
          method: "POST",
          headers: headers(),
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: "Say hi." }],
            max_tokens: 16,
            stream: false,
          }),
          signal: withTimeout(25_000, signal),
          cache: "no-store",
        });
      } catch (e) {
        throw networkError(e);
      }
      if (!res.ok) throw await toProviderError(res);
      // Drain the body so the connection can be reused.
      await res.text().catch(() => "");
    },
  };
}

/** Re-export so provider files only import from one place. */
export { ProviderError };
