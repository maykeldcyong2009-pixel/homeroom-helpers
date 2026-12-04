/**
 * GET /api/youtube/search?q=... -> up to 12 embeddable videos (Safe Search on).
 * Needs YOUTUBE_API_KEY (YouTube Data API v3) on the server; without it the
 * Videos tab still works with pasted links. Results are cached for 6 hours
 * because each search uses 100 of the free 10,000 daily quota units.
 */
import { allowRequest, visitorKey } from "@/lib/server/rateLimit";
import { sharedGet, sharedPut } from "@/lib/server/sharedCache";
import type { VideoResult } from "@/lib/shared/youtube";

export const dynamic = "force-dynamic";

const key = () => process.env.YOUTUBE_API_KEY?.trim() ?? "";
const cache = new Map<string, { at: number; results: VideoResult[] }>();
const TTL = 6 * 60 * 60;

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export async function GET(req: Request) {
  if (!key()) return Response.json({ configured: false, results: [] });
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (q.length < 2) return Response.json({ configured: true, results: [] });
  if (!allowRequest(`yt:${visitorKey(req)}`, 10)) {
    return Response.json({ configured: true, error: "Too many searches. Wait a minute and try again.", results: [] }, { status: 429 });
  }

  const ck = `yt:${q.toLowerCase()}`;
  const mem = cache.get(ck);
  if (mem && Date.now() - mem.at < TTL * 1000) return Response.json({ configured: true, results: mem.results });
  const shared = await sharedGet<VideoResult[]>(ck);
  if (shared) return Response.json({ configured: true, results: shared });

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.search = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    safeSearch: "strict",
    maxResults: "12",
    q,
    key: key(),
  }).toString();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      console.error("[youtube] search failed:", r.status, (await r.text()).slice(0, 300));
      const msg = r.status === 403 ? "Video search is out of searches for today. Paste a link instead." : "Video search isn't working right now. Paste a link instead.";
      return Response.json({ configured: true, error: msg, results: [] }, { status: 502 });
    }
    const data = (await r.json()) as {
      items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string } } } }>;
    };
    const results: VideoResult[] = (data.items ?? []).flatMap((it) =>
      it.id?.videoId
        ? [{
            id: it.id.videoId,
            title: decode(it.snippet?.title ?? ""),
            channel: decode(it.snippet?.channelTitle ?? ""),
            thumb: it.snippet?.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${it.id.videoId}/mqdefault.jpg`,
          }]
        : [],
    );
    cache.set(ck, { at: Date.now(), results });
    if (cache.size > 500) cache.clear();
    await sharedPut(ck, results, TTL);
    return Response.json({ configured: true, results });
  } catch (e) {
    console.error("[youtube] search error:", e);
    return Response.json({ configured: true, error: "Video search isn't working right now. Paste a link instead.", results: [] }, { status: 502 });
  }
}
