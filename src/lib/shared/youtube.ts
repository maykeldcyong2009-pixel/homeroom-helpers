/**
 * YouTube links for the Videos tab. Videos play in YouTube's own embedded
 * player (youtube-nocookie.com), straight from YouTube.
 */
export type YouTubeLink = { kind: "video"; id: string; start?: number } | { kind: "playlist"; list: string };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const LIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"]);

/** "1m30s", "90", "1h2m3s" -> seconds. */
function parseStart(t: string | null): number | undefined {
  if (!t) return undefined;
  if (/^\d+$/.test(t)) return Number(t) || undefined;
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return undefined;
  const secs = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return secs || undefined;
}

/** Accepts watch, youtu.be, shorts, live, embed and playlist links, or a bare 11-character video id. */
export function parseYouTubeLink(input: string): YouTubeLink | null {
  const text = input.trim();
  if (VIDEO_ID.test(text)) return { kind: "video", id: text };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname)) return null;
  const start = parseStart(url.searchParams.get("t") ?? url.searchParams.get("start"));
  const withStart = (id: string): YouTubeLink => (start ? { kind: "video", id, start } : { kind: "video", id });

  if (url.hostname === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return VIDEO_ID.test(id) ? withStart(id) : null;
  }
  const v = url.searchParams.get("v");
  if (v && VIDEO_ID.test(v)) return withStart(v);
  const parts = url.pathname.split("/").filter(Boolean);
  if (["shorts", "live", "embed", "v"].includes(parts[0]) && parts[1] && VIDEO_ID.test(parts[1])) return withStart(parts[1]);
  const list = url.searchParams.get("list");
  if (list && LIST_ID.test(list)) return { kind: "playlist", list };
  return null;
}

export function youTubeEmbedUrl(l: YouTubeLink): string {
  const common = "rel=0&modestbranding=1&playsinline=1";
  if (l.kind === "playlist") return `https://www.youtube-nocookie.com/embed/videoseries?list=${l.list}&${common}`;
  return `https://www.youtube-nocookie.com/embed/${l.id}?${common}${l.start ? `&start=${l.start}` : ""}`;
}

export const youTubeKey = (l: YouTubeLink) => (l.kind === "playlist" ? `list:${l.list}` : `video:${l.id}`);

/** One search result from /api/youtube/search. */
export interface VideoResult {
  id: string;
  title: string;
  channel: string;
  thumb: string;
}
