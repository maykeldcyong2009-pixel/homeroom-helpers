/**
 * Cloudflare Workers AI adapter.
 *
 * When the site runs on Cloudflare Workers with an `AI` binding (see
 * wrangler.jsonc), these Helpers need no API key at all: requests go through
 * the binding and use the account's free daily allowance (10,000 "neurons" a
 * day on the free plan, roughly a few hundred answers). Off Workers (e.g.
 * `next dev`) there is no binding, so the classroom simply stays closed.
 *
 * Workers AI speaks the OpenAI chat format, so we reuse the OpenAI-compatible
 * adapter and only swap the transport.
 */
import { createOpenAICompatAdapter } from "./openaiCompat";
import type { ModelInfo } from "./types";

interface AiBinding {
  run(model: string, inputs: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
  models(params?: Record<string, string | number | boolean>): Promise<Array<{ name: string; properties?: Array<{ property_id: string; value: string }> }>>;
}

/** The `AI` binding of the current request, if we're on Workers. */
function binding(): AiBinding | undefined {
  try {
    // OpenNext keeps the request's Cloudflare context on this global symbol
    // (the same place getCloudflareContext() reads from).
    const ctx = (globalThis as Record<symbol, { env?: { AI?: AiBinding } } | undefined>)[Symbol.for("__cloudflare-context__")];
    return ctx?.env?.AI;
  } catch {
    return undefined;
  }
}

/** Workers AI models we know can look at pictures. */
const VISION = /llama-4-scout|llama-3\.2-11b-vision|gemma-[34]|mistral-small-3\.1|inkling/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const workersaiAdapter = {
  ...createOpenAICompatAdapter({
    id: "workersai",
    label: "Cloudflare",
    keyEnv: "AI",
    baseUrl: () => "workers-ai:",
    isConfigured: () => !!binding(),
    async fetcher(url, init) {
      const ai = binding();
      if (!ai) return json({ errors: [{ message: "Workers AI binding is missing" }] }, 503);
      try {
        if (url.endsWith("/models")) {
          return json({ data: await ai.models({ task: "Text Generation", per_page: 100 }) });
        }
        const { model, ...inputs } = JSON.parse(String(init.body ?? "{}")) as { model: string } & Record<string, unknown>;
        // returnRawResponse hands back the HTTP response (an SSE stream when
        // stream: true), so errors and streaming work exactly like the others.
        return (await ai.run(model, inputs, { returnRawResponse: true })) as Response;
      } catch (e) {
        // The binding throws "5035: ..." style errors; keep the text for classifyError.
        const message = e instanceof Error ? e.message : String(e);
        return json({ errors: [{ message }] }, /5035|5016|5018/.test(message) ? 403 : 500);
      }
    },
    mapModels(raw) {
      const data = (raw as { data?: Array<{ name?: string }> })?.data ?? [];
      return data
        .filter((m): m is { name: string } => typeof m.name === "string")
        .map<ModelInfo>((m) => ({ provider: "workersai", id: m.name, vision: VISION.test(m.name) || undefined }));
    },
  }),
  setupNote: "Add an AI binding in wrangler.jsonc (Cloudflare Workers only).",
};
