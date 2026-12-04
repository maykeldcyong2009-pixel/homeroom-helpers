/**
 * Google Gemini (AI Studio free tier) adapter.
 *
 * Gemini does not use the OpenAI format, so this file translates:
 *   our messages  -> { contents: [{ role, parts: [{ text } | { inline_data }] }] }
 *   SSE chunks    -> { candidates[0].content.parts[].text }
 *
 * The model list is read from the API at startup because Google renames
 * models often (see helpers.json for how featured Helpers are matched).
 */
import type { ChatMessage } from "@/lib/shared/types";
import { networkError, readSSE, toProviderError, withTimeout } from "./http";
import { ProviderError, type ChatChunk, type ModelInfo, type ProviderAdapter } from "./types";

const baseUrl = () =>
  process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com/v1beta";
const key = () => process.env.GEMINI_API_KEY?.trim() ?? "";

/** The key travels in a header (not the URL) so it never shows up in logs. */
const headers = () => ({ "Content-Type": "application/json", "x-goog-api-key": key() });

interface GeminiModel {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
  thinking?: boolean;
}

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

/** Gemma models on the Gemini API reject `systemInstruction`. */
const isGemma = (model: string) => model.startsWith("gemma");

function toGeminiContents(model: string, system: string, messages: ChatMessage[]) {
  const contents = messages.map((m, i) => {
    const parts: GeminiPart[] = [];
    let text = m.content;
    // For Gemma, fold the instructions into the first user turn instead.
    if (isGemma(model) && i === 0 && m.role === "user") text = `${system}\n\n---\n\n${text}`;
    if (text) parts.push({ text });
    for (const img of m.role === "user" ? (m.images ?? []) : []) {
      const match = img.match(/^data:([^;]+);base64,(.+)$/);
      if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
    }
    if (parts.length === 0) parts.push({ text: "Please look at this picture." });
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  return contents;
}

export const geminiAdapter: ProviderAdapter = {
  id: "gemini",
  label: "Google Gemini",
  keyEnv: "GEMINI_API_KEY",

  isConfigured: () => key().length > 0,

  async listModels(signal) {
    const all: ModelInfo[] = [];
    let pageToken = "";
    // Follow pagination (usually one page with pageSize=1000).
    for (let page = 0; page < 5; page++) {
      const url = `${baseUrl()}/models?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      let res: Response;
      try {
        res = await fetch(url, { headers: headers(), signal: withTimeout(15_000, signal), cache: "no-store" });
      } catch (e) {
        throw networkError(e);
      }
      if (!res.ok) throw await toProviderError(res);
      const json = (await res.json()) as { models?: GeminiModel[]; nextPageToken?: string };
      for (const m of json.models ?? []) {
        if (!m.name || !m.supportedGenerationMethods?.includes("generateContent")) continue;
        const id = m.name.replace(/^models\//, "");
        all.push({
          provider: "gemini",
          id,
          name: m.displayName,
          // Gemini and Gemma 3+ accept images.
          vision: /^(gemini|gemma-[3-9])/.test(id),
          thinks: m.thinking === true,
        });
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return all;
  },

  async *streamChat({ model, messages, system, maxTokens, signal }): AsyncGenerator<ChatChunk> {
    const body: Record<string, unknown> = {
      contents: toGeminiContents(model, system, messages),
      generationConfig: { maxOutputTokens: maxTokens },
    };
    if (!isGemma(model)) body.systemInstruction = { parts: [{ text: system }] };

    let res: Response;
    try {
      res = await fetch(`${baseUrl()}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(body),
        signal: withTimeout(180_000, signal),
        cache: "no-store",
      });
    } catch (e) {
      throw networkError(e);
    }
    if (!res.ok || !res.body) throw await toProviderError(res);

    for await (const data of readSSE(res.body)) {
      let json: {
        error?: { code?: number; message?: string };
        promptFeedback?: { blockReason?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
      };
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (json.error) {
        throw new ProviderError("server", json.error.message ?? "Stream error", json.error.code ?? 500);
      }
      if (json.promptFeedback?.blockReason) {
        yield { type: "delta", text: "I can't help with that one. Let's try a different question!" };
        return;
      }
      for (const part of json.candidates?.[0]?.content?.parts ?? []) {
        if (part.text) yield { type: part.thought ? "thinking" : "delta", text: part.text };
      }
    }
  },

  async probe(model, signal) {
    let res: Response;
    try {
      res = await fetch(`${baseUrl()}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Say hi." }] }],
          generationConfig: { maxOutputTokens: 16 },
        }),
        signal: withTimeout(25_000, signal),
        cache: "no-store",
      });
    } catch (e) {
      throw networkError(e);
    }
    if (!res.ok) throw await toProviderError(res);
    await res.text().catch(() => "");
  },
};
