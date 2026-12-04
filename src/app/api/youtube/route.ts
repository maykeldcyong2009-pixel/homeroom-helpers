/**
 * GET /api/youtube?op=...  (server side so the YouTube key stays secret)
 *   op=status                     -> { configured }
 *   op=home&topic=math&page=TOKEN -> VideoPage<VideoCard>
 *   op=search&q=...&page=TOKEN    -> VideoPage<VideoCard>
 *   op=video&id=ID                -> { video, related }
 *   op=channel&id=ID&page=TOKEN   -> { channel, videos }
 *   op=comments&id=ID&page=TOKEN  -> VideoPage<CommentItem>
 */
import { allowRequest, visitorKey } from "@/lib/server/rateLimit";
import {
  channelPage, homeFeed, relatedVideos, searchVideos, videoComments, videoDetails, YouTubeError, youtubeKey,
} from "@/lib/server/youtube";

export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{6,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{1,100}$/;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const op = p.get("op") ?? "status";
  if (op === "status" || !youtubeKey()) return Response.json({ configured: !!youtubeKey() }, { status: op === "status" ? 200 : 503 });
  if (!allowRequest(`yt:${visitorKey(req)}`, 40)) {
    return Response.json({ error: "Slow down a little. Try again in a minute." }, { status: 429 });
  }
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
