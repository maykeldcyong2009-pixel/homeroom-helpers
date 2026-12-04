/**
 * GET /api/youtube?op=...  (server side so the YouTube key stays secret)
 *   op=status                     -> { configured }
 *   op=home&topic=math&page=TOKEN -> VideoPage<VideoCard>
 *   op=search&q=...&page=TOKEN    -> VideoPage<VideoCard>
 *   op=video&id=ID                -> { video, related }
 *   op=channel&id=ID&page=TOKEN   -> { channel, videos }
 *   op=comments&id=ID&page=TOKEN  -> VideoPage<CommentItem>
 *   op=music-top&page=TOKEN       -> VideoPage<Song>   (Music tab)
 *   op=music-search&q=...         -> VideoPage<Song>
 *   op=music-genre&g=GENRE_ID     -> VideoPage<Song>
 *   op=music-audio&id=VIDEO       -> { song: Song | null }  (the audio version of a song)
 *   op=music-artist&id=CHANNEL&n=NAME -> { items: Song[] }
 *   op=music-like&artist=NAME&id=CHANNEL -> { items: Song[] }
 */
import { allowShared, visitorKey } from "@/lib/server/rateLimit";
import {
  artistSongs, audioVersion, channelPage, homeFeed, musicSearch, musicTop, musicGenre, relatedVideos, searchVideos, similarSongs, videoComments,
  videoDetails, YouTubeError, youtubeKey, ytVisitor,
} from "@/lib/server/youtube";

export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{6,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{1,100}$/;
/** Ops whose input is free text or any id, so they can miss the cache and cost a 100-unit search. */
const SEARCHY = new Set(["search", "music-search", "music-like", "music-artist", "music-audio"]);

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const op = p.get("op") ?? "status";
  if (op === "status" || !youtubeKey()) return Response.json({ configured: !!youtubeKey() }, { status: op === "status" ? 200 : 503 });
  const slow = () => Response.json({ error: "Slow down a little. Try again in a minute." }, { status: 429, headers: { "Retry-After": "60" } });
  if (!(await allowShared("API_LIMIT", req, 120))) return slow();
  if (SEARCHY.has(op) && !(await allowShared("SEARCH_LIMIT", req, 20))) return slow();
  return ytVisitor.run(visitorKey(req), () => handle(op, p));
}

async function handle(op: string, p: URLSearchParams): Promise<Response> {
  const page = p.get("page") ?? undefined;
  if (page && !TOKEN.test(page)) return Response.json({ error: "Bad page." }, { status: 400 });
  const id = p.get("id") ?? "";

  try {
    switch (op) {
      case "home":
        return Response.json(await homeFeed(p.get("topic") ?? "", page));
      case "search": {
        const q = p.get("q")?.trim() ?? "";
        if (q.length < 2) return Response.json({ items: [] });
        return Response.json(await searchVideos(q, page));
      }
      case "video": {
        if (!ID.test(id)) return Response.json({ error: "Bad video id." }, { status: 400 });
        const video = await videoDetails(id);
        const related = await relatedVideos(id).catch(() => []);
        return Response.json({ video, related });
      }
      case "channel":
        if (!ID.test(id)) return Response.json({ error: "Bad channel id." }, { status: 400 });
        return Response.json(await channelPage(id, page));
      case "comments":
        if (!ID.test(id)) return Response.json({ error: "Bad video id." }, { status: 400 });
        return Response.json(await videoComments(id, page));
      case "music-audio":
        if (!ID.test(id)) return Response.json({ error: "Bad song id." }, { status: 400 });
        return Response.json(await audioVersion(id));
      case "music-genre":
        return Response.json(await musicGenre((p.get("g") ?? "").slice(0, 20), page));
      case "music-top":
        return Response.json(await musicTop(page));
      case "music-search": {
        const q = p.get("q")?.trim() ?? "";
        if (q.length < 2) return Response.json({ items: [] });
        return Response.json(await musicSearch(q, page));
      }
      case "music-artist":
        if (!ID.test(id)) return Response.json({ error: "Bad artist id." }, { status: 400 });
        return Response.json({ items: await artistSongs(id, (p.get("n") ?? "").trim().slice(0, 80) || undefined) });
      case "music-like": {
        const artist = p.get("artist")?.trim() ?? "";
        if (artist.length < 1 || artist.length > 80) return Response.json({ items: [] });
        const ch = p.get("id") ?? "";
        return Response.json({ items: await similarSongs(artist, ID.test(ch) ? ch : undefined) });
      }
      default:
        return Response.json({ error: "Unknown request." }, { status: 400 });
    }
  } catch (e) {
    if (e instanceof YouTubeError) {
      return Response.json({ error: e.message, kind: e.kind }, { status: e.kind === "not_found" ? 404 : e.kind === "quota" ? 429 : 502 });
    }
    console.error("[youtube] unexpected:", e);
    return Response.json({ error: "Videos aren't loading right now." }, { status: 500 });
  }
}
