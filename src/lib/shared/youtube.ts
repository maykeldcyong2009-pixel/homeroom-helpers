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

// ---------------------------------------------------------------- Browsing (the Videos tab)

/** A video in a list (home, search, up next, channel). */
export interface VideoCard {
  id: string;
  title: string;
  channel: string;
  channelId: string;
  thumb: string;
  duration?: string; // "12:34"
  views?: number;
  published?: string; // ISO date
  live?: boolean;
}

export interface VideoDetails extends VideoCard {
  description: string;
  likes?: number;
  comments?: number;
  channelThumb?: string;
  subscribers?: number;
}

export interface ChannelInfo {
  id: string;
  title: string;
  description: string;
  thumb: string;
  banner?: string;
  subscribers?: number;
  videoCount?: number;
}

export interface CommentItem {
  id: string;
  author: string;
  authorThumb: string;
  text: string;
  likes: number;
  published: string;
  replies: number;
}

export interface VideoPage<T> {
  items: T[];
  next?: string;
}

/** "PT1H2M3S" -> "1:02:03", "PT4M5S" -> "4:05". */
export function formatDuration(iso: string | undefined): string | undefined {
  const m = iso?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return undefined;
  const h = Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0);
  const min = Number(m[3] ?? 0);
  const s = Number(m[4] ?? 0);
  if (!h && !min && !s) return undefined; // live streams report P0D
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(min).padStart(2, "0")}:${ss}` : `${min}:${ss}`;
}

/** 1234567 -> "1.2M". */
export function compactCount(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return "";
  if (n < 1000) return String(n);
  const units: Array<[number, string]> = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [v, u] of units) {
    if (n >= v) {
      const x = n / v;
      return `${x < 10 ? Math.floor(x * 10) / 10 : Math.floor(x)}${u}`;
    }
  }
  return String(n);
}

/** "3 days ago" style text. */
export function timeAgo(iso: string | undefined, now = Date.now()): string {
  if (!iso) return "";
  const secs = Math.max(0, (now - Date.parse(iso)) / 1000);
  const steps: Array<[number, string]> = [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [s, name] of steps) {
    if (secs >= s) {
      const n = Math.floor(secs / s);
      return `${n} ${name}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

/** Topic chips on the Videos home page. "" = the default feed. */
export const VIDEO_TOPICS: Array<{ id: string; label: string; query?: string }> = [
  { id: "", label: "For you", query: "TED-Ed Kurzgesagt Veritasium Crash Course" },
  { id: "study", label: "Study tips", query: "study tips for students" },
  { id: "math", label: "Math", query: "math lesson explained" },
  { id: "science", label: "Science", query: "science explained for students" },
  { id: "history", label: "History", query: "history explained" },
  { id: "coding", label: "Coding", query: "coding tutorial for beginners" },
  { id: "english", label: "Writing", query: "how to write better essays" },
  { id: "languages", label: "Languages", query: "learn spanish lesson" },
  { id: "music", label: "Study music", query: "lofi study music" },
  { id: "space", label: "Space", query: "space documentary" },
];
