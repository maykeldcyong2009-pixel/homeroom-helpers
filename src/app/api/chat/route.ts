/**
 * POST /api/chat -> streams a Helper's reply as NDJSON (one StreamEvent per line).
 *
 * This route is the only place that talks to the providers, so API keys stay
 * on the server. It also turns rate limits into friendly "on a break"
 * messages with suggestions for similar Helpers. The answer itself (Auto-pick,
 * Team mode, Token saver) is put together in src/lib/server/answer.ts.
 *
 * Body: { helperId, messages, subject?, settings?: { team, saver, auto } }.
 * Missing settings mean all off, so older clients keep working.
 */
import { MAX_IMAGES, type ChatErrorKind, type ChatMessage, type ChatRequestBody, type StreamEvent } from "@/lib/shared/types";
import { answer, ERROR_MESSAGES } from "@/lib/server/answer";
import { parseSettings } from "@/lib/server/chatSettings";
import { getConfig } from "@/lib/server/config";
import { readPictures } from "@/lib/server/pictureReader";
import { PROVIDERS } from "@/lib/server/providers";
import { allowShared } from "@/lib/server/rateLimit";
import { getHelpers, recordFailure } from "@/lib/server/registry";
import { markHealthy } from "@/lib/server/status";

export const dynamic = "force-dynamic";

const MAX_MESSAGES = 40;
const MAX_CHARS = 20_000;
const MAX_IMAGE_CHARS = 6_000_000; // ~4.5 MB image as base64
const MAX_NOTES = 10_000;
/** Biggest request we read: the newest pictures plus the text history. */
const MAX_BODY_BYTES = MAX_IMAGES * MAX_IMAGE_CHARS + 2_000_000;
const SHORT_ID = /^[A-Za-z0-9:._/@-]{1,160}$/;
const IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/** Validate and trim the incoming conversation. Returns an error string if invalid. */
function cleanMessages(raw: unknown): ChatMessage[] | string {
  if (!Array.isArray(raw) || raw.length === 0) return "No messages sent.";
  const msgs = raw.slice(-MAX_MESSAGES);
  const out: ChatMessage[] = [];
  for (const m of msgs) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") {
      return "Bad message format.";
    }
    if (m.content.length > MAX_CHARS) return "That message is too long. Try splitting it up.";
    const msg: ChatMessage = { role: m.role, content: m.content };
    if (m.role === "user") {
      // Accept `images` (and the older single `image` field).
      const imgs: unknown[] = Array.isArray(m.images) ? m.images : typeof m.image === "string" ? [m.image] : [];
      if (imgs.length > MAX_IMAGES) return `You can attach up to ${MAX_IMAGES} pictures at a time.`;
      for (const img of imgs) {
        if (typeof img !== "string" || img.length > MAX_IMAGE_CHARS || !IMAGE_RE.test(img)) {
          return "That picture couldn't be read. Try a different photo.";
        }
      }
      if (imgs.length) msg.images = imgs as string[];
      if (typeof m.pictureNotes === "string" && m.pictureNotes.trim()) msg.pictureNotes = m.pictureNotes.slice(0, MAX_NOTES);
    }
    out.push(msg);
  }
  // Only the newest pictures are sent along, to keep requests small.
  // (Older ones live on as their picture notes, when they have them.)
  let seenImages = false;
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i].images) {
      if (seenImages) delete out[i].images;
      seenImages = true;
    }
  }
  if (out[out.length - 1].role !== "user") return "The last message should be from you.";

  // Some providers (Gemini) require turns to alternate and to start with the
  // student. After a failed answer there can be two questions in a row, so
  // merge neighbours with the same role and drop any leading Helper turns.
  const merged: ChatMessage[] = [];
  for (const m of out) {
    const prev = merged[merged.length - 1];
    if (!prev && m.role === "assistant") continue;
    if (prev && prev.role === m.role) {
      prev.content = [prev.content, m.content].filter(Boolean).join("\n\n");
      if (m.images) prev.images = [...(prev.images ?? []), ...m.images].slice(-MAX_IMAGES);
      if (m.pictureNotes) prev.pictureNotes = [prev.pictureNotes, m.pictureNotes].filter(Boolean).join("\n\n");
    } else {
      merged.push({ ...m });
    }
  }
  return merged;
}

function sameHost(origin: string, req: Request): boolean {
  try {
    return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

/** Reads the body as text, giving up (null) once it passes `max` bytes. */
async function readLimited(req: Request, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.byteLength;
  }
  return new TextDecoder().decode(all);
}

export async function POST(req: Request) {
  const config = getConfig();

  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return Response.json({ error: "Bad request." }, { status: 415 });
  }
  // Only this site's own pages may use the chat (stops other sites from
  // spending the free quota through visitors' browsers).
  const origin = req.headers.get("origin");
  if (origin && sameHost(origin, req) === false) return Response.json({ error: "Not allowed." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return Response.json({ error: "That message is too big. Try smaller pictures." }, { status: 413 });
  }

  let body: ChatRequestBody;
  try {
    const text = await readLimited(req, MAX_BODY_BYTES);
    if (text === null) return Response.json({ error: "That message is too big. Try smaller pictures." }, { status: 413 });
    body = JSON.parse(text) as ChatRequestBody;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const helperId = typeof body.helperId === "string" && SHORT_ID.test(body.helperId) ? body.helperId : "";
  const subject = typeof body.subject === "string" && SHORT_ID.test(body.subject) ? body.subject : undefined;

  const encoder = new TextEncoder();
  const line = (e: StreamEvent) => encoder.encode(JSON.stringify(e) + "\n");
  /** One-shot stream containing a single error event (keeps the client simple). */
  const errorStream = (kind: ChatErrorKind, suggestions: string[] = [], message = ERROR_MESSAGES[kind]) =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(line({ type: "error", kind, message, suggestions }));
          c.close();
        },
      }),
      { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } },
    );

  if (!(await allowShared("CHAT_LIMIT", req, config.settings.requestsPerMinutePerVisitor))) {
    return errorStream("too_fast");
  }

  const cleaned = cleanMessages(body.messages);
  if (typeof cleaned === "string") return errorStream("bad_request", [], cleaned);

  const settings = parseSettings(body.settings);
  const helpers = await getHelpers();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of answer(
          {
            helperId,
            helpers,
            messages: cleaned,
            subject,
            settings,
            maxTokens: config.settings.maxReplyTokens,
            signal: req.signal, // student pressed Stop -> cancel upstream too
          },
          {
            providers: PROVIDERS,
            readPictures,
            recordFailure: (h, e) => recordFailure(h, e, config),
            markHealthy,
            getHelpers,
          },
        )) {
          controller.enqueue(line(event));
        }
      } catch (e) {
        if (!req.signal.aborted) {
          console.warn("[chat] failed:", e instanceof Error ? e.message : e);
          controller.enqueue(line({ type: "error", kind: "server", message: ERROR_MESSAGES.server, suggestions: [] }));
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no", // don't let proxies buffer the stream
    },
  });
}
