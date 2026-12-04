/**
 * Small HTTP helpers shared by all adapters: timeouts, SSE line parsing and
 * turning provider error responses into ProviderError.
 */
import { ProviderError, type ProviderErrorKind } from "./types";

/** Combine an optional caller signal with a timeout. */
export function withTimeout(ms: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * Read a Server-Sent Events body and yield each `data:` payload (as a string).
 * Comment lines (": keep-alive") and the "[DONE]" sentinel are skipped.
 */
export async function* readSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        yield data;
      }
    }
    const last = buffer.trim();
    if (last.startsWith("data:")) {
      const data = last.slice(5).trim();
      if (data && data !== "[DONE]") yield data;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Parse a Retry-After header (seconds or HTTP date). */
function parseRetryAfter(res: Response): number | undefined {
  const h = res.headers.get("retry-after");
  if (h) {
    const n = Number(h);
    if (Number.isFinite(n)) return Math.max(1, Math.ceil(n));
    const date = Date.parse(h);
    if (!Number.isNaN(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  }
  // OpenRouter sends a reset timestamp in milliseconds.
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > Date.now()) {
    return Math.ceil((reset - Date.now()) / 1000);
  }
  return undefined;
}

/** Pull a human message out of the many error shapes providers use. */
export function extractErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return typeof body === "string" && body ? body : fallback;
  const b = body as Record<string, unknown>;
  const err = b.error;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    if (typeof e.message === "string") return e.message;
  }
  // Cloudflare: { errors: [{ code, message }] } or { internalCode, description }.
  if (Array.isArray(b.errors) && b.errors[0] && typeof b.errors[0] === "object") {
    const e = b.errors[0] as Record<string, unknown>;
    if (typeof e.message === "string") return e.code ? `${e.code}: ${e.message}` : e.message;
  }
  if (typeof b.description === "string") return b.internalCode ? `${b.internalCode}: ${b.description}` : b.description;
  for (const k of ["detail", "message", "title"]) {
    if (typeof b[k] === "string") return b[k] as string;
  }
  return fallback;
}

/** Classify a failed response into a ProviderError. */
export async function toProviderError(res: Response): Promise<ProviderError> {
  const text = await res.text().catch(() => "");
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* plain-text error body */
  }
  const message = extractErrorMessage(body, `${res.status} ${res.statusText}`).slice(0, 500);
  return classifyError(res.status, message, parseRetryAfter(res) ?? retryFromBody(body));
}

/** Shared status-code -> kind rules. */
export function classifyError(status: number, message: string, retryAfterSec?: number): ProviderError {
  const lower = message.toLowerCase();
  let kind: ProviderErrorKind;
  // Cloudflare Workers AI: models that need a paid plan, a license agreement or
  // special access never work for us, so hide them.
  if (/not available on the workers free plan|model agreement|not allowed to access|\b50(35|16|18)\b/.test(lower)) {
    return new ProviderError("quota_zero", message, status);
  }
  // Cloudflare Workers AI: the free daily allowance (shared by every model) is used up.
  if (/daily free allocation|neurons|\b3036\b/.test(lower)) {
    return new ProviderError("rate_limit", message, status || 429, 3600, true);
  }
  if (status === 429 || lower.includes("rate limit") || lower.includes("resource_exhausted")) {
    // Google says "limit: 0" when a model has no free quota at all.
    kind = /limit:\s*0\b/.test(lower) ? "quota_zero" : "rate_limit";
  } else if (status === 401 || status === 403) {
    // NVIDIA uses 403 for "this model isn't available to your account".
    kind = lower.includes("not found") || lower.includes("not available") ? "not_found" : "auth";
  } else if (status === 404 || status === 410) {
    kind = "not_found";
  } else if (
    status === 400 &&
    /(not found|not supported|does not exist|unknown model|invalid model|no endpoints|deprecated|is not a valid model)/.test(lower)
  ) {
    kind = "not_found";
  } else if (status >= 400 && status < 500) {
    kind = "bad_request";
  } else {
    kind = "server";
  }
  // OpenRouter's daily allowance for ":free" models is shared by every free model.
  const providerWide = lower.includes("free-models-per-day");
  return new ProviderError(kind, message, status, retryAfterSec, providerWide);
}

/** Google puts the retry delay inside the error body ("retryDelay": "37s"). */
function retryFromBody(body: unknown): number | undefined {
  const json = JSON.stringify(body ?? "");
  const m = json.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  return m ? Math.ceil(Number(m[1])) : undefined;
}

/** Wrap network-level failures (DNS, timeout) as ProviderError. */
export function networkError(e: unknown): ProviderError {
  if (e instanceof Error && e.name === "AbortError") throw e; // caller cancelled
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof Error && e.name === "TimeoutError") {
    return new ProviderError("server", "The Helper took too long to respond.", 504);
  }
  return new ProviderError("server", `Network problem: ${msg}`, 0);
}
