/**
 * Picture reader: lets EVERY Helper "read" photos.
 *
 * When a student sends pictures to a Helper that can't see images, we first ask
 * a Helper that can (Gemini, Nemotron VL, …) to write careful notes: all the
 * text transcribed, math in LaTeX, diagrams and tables described. The chosen
 * Helper then answers from those notes.
 *
 * Results are cached for a few minutes, and identical pictures being read at
 * the same moment (e.g. Compare mode asking 3 Helpers) share one request.
 */
import { getConfig } from "./config";
import { PROVIDERS } from "./providers";
import { getHelpers, recordFailure, type ServerHelper } from "./registry";

const READER_SYSTEM = [
  "You are a careful picture reader helping another study helper who cannot see images.",
  "For each picture, in order:",
  "1. Transcribe ALL visible text exactly, keeping line breaks and numbering (handwriting too, best effort; mark unclear words with [?]).",
  "2. Write any math in LaTeX ($...$ inline, $$...$$ display).",
  "3. Describe diagrams, graphs, charts, maps and drawings precisely (labels, axes, values, arrows). Put tables in Markdown.",
  "Do NOT solve or answer the student's question. Only report what the pictures show.",
  "Start each picture with a heading like '### Picture 1'. Be thorough but don't add filler.",
].join("\n");

const MAX_NOTES = 8000;
const CACHE_MS = 10 * 60_000;

type Result = { notes: string; reader: ServerHelper } | null;

// Shared across requests in this server instance.
const g = globalThis as unknown as { __hhPictureCache?: Map<string, { at: number; result: Promise<Result> }> };
const cache: Map<string, { at: number; result: Promise<Result> }> = (g.__hhPictureCache ??= new Map());

async function hashImages(images: string[]): Promise<string> {
  const bytes = new TextEncoder().encode(images.join("|"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Best Helpers for reading pictures: free, can see, fast Gemini first, featured next. */
function readerCandidates(helpers: ServerHelper[]): ServerHelper[] {
  const score = (h: ServerHelper) =>
    (h.provider === "gemini" ? 4 : 0) + (h.speed === "fast" ? 2 : 0) + (h.featured ? 1 : 0);
  return helpers.filter((h) => h.vision && h.status === "free").sort((a, b) => score(b) - score(a));
}

async function readOnce(images: string[], question: string, signal?: AbortSignal): Promise<Result> {
  const config = getConfig();
  const candidates = readerCandidates(await getHelpers()).slice(0, 3);
  for (const reader of candidates) {
    try {
      let notes = "";
      for await (const chunk of PROVIDERS[reader.provider].streamChat({
        model: reader.modelId,
        system: READER_SYSTEM,
        maxTokens: 2048,
        signal,
        messages: [
          {
            role: "user",
            content: `The student's question (for context only, don't answer it): ${question.trim() || "(no text, just the picture)"}\n\nPlease read the ${images.length > 1 ? `${images.length} attached pictures` : "attached picture"}.`,
            images,
          },
        ],
      })) {
        if (chunk.type === "delta") notes += chunk.text;
        if (notes.length > MAX_NOTES) break;
      }
      // Drop any inline <think> scratch work some models include.
      notes = notes.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim().slice(0, MAX_NOTES);
      if (notes) return { notes, reader };
    } catch (e) {
      if (signal?.aborted) return null;
      console.warn(`[pictures] ${reader.provider}:${reader.modelId} couldn't read:`, e instanceof Error ? e.message : e);
      recordFailure(reader, e, config);
    }
  }
  return null;
}

/** Notes describing `images`, or null if no picture-reading Helper is available. */
export async function readPictures(images: string[], question: string, signal?: AbortSignal): Promise<Result> {
  const key = await hashImages(images);
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.at > CACHE_MS) cache.delete(k);

  const hit = cache.get(key);
  if (hit) {
    const result = await hit.result;
    if (result) return result;
  }
  const result = readOnce(images, question, signal);
  cache.set(key, { at: now, result });
  const done = await result;
  if (!done) cache.delete(key); // don't cache failures
  return done;
}
