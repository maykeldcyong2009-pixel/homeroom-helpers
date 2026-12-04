/**
 * YouTube Data API v3 for the Videos tab (server only; the key never reaches
 * the browser). Every answer is cached in memory and in the shared KV cache,
 * because the free quota is 10,000 units a day and a search costs 100.
 * Searches use Safe Search "strict" and only return embeddable videos.
 */
import type { ChannelInfo, CommentItem, VideoCard, VideoDetails, VideoPage } from "@/lib/shared/youtube";
import { formatDuration, VIDEO_TOPICS } from "@/lib/shared/youtube";
import { artistsIn, durationSeconds, isAudioOnly, MUSIC_GENRES, NOT_A_SONG, parseArtTrack, parseSongTitle, type Song } from "@/lib/shared/music";
import { AsyncLocalStorage } from "node:async_hooks";
import { sharedGet, sharedPut } from "./sharedCache";

export const youtubeKey = () => process.env.YOUTUBE_API_KEY?.trim() ?? "";
const BASE = () => process.env.YOUTUBE_API_BASE?.trim() || "https://www.googleapis.com/youtube/v3";
const REGION = () => process.env.YOUTUBE_REGION?.trim() || "US";

export class YouTubeError extends Error {
  constructor(
    message: string,
    public kind: "quota" | "not_found" | "failed",
  ) {
    super(message);
  }
}

const mem = new Map<string, { until: number; value: unknown }>();

async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = mem.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const shared = await sharedGet<T>(`yt2:${key}`);
  if (shared) {
    mem.set(key, { until: Date.now() + ttlSeconds * 1000, value: shared });
    return shared;
  }
  const value = await load();
  if (mem.size > 800) mem.clear();
  mem.set(key, { until: Date.now() + ttlSeconds * 1000, value });
  await sharedPut(`yt2:${key}`, value, ttlSeconds);
  return value;
}

async function api<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const url = new URL(`${BASE()}/${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, v);
  url.searchParams.set("key", youtubeKey());
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) {
    const body = (await r.text()).slice(0, 400);
    console.error(`[youtube] ${path} failed: ${r.status} ${body}`);
    if (r.status === 403 && /quota/i.test(body)) throw new YouTubeError("Video browsing is out of quota for today. It resets at midnight Pacific time.", "quota");
    if (r.status === 404) throw new YouTubeError("That video or channel wasn't found.", "not_found");
    throw new YouTubeError("Videos aren't loading right now. Try again in a minute.", "failed");
  }
  return (await r.json()) as T;
}

// ---------------------------------------------------------------- Raw API shapes (only what we read)

interface Thumbs {
  default?: { url?: string };
  medium?: { url?: string };
  high?: { url?: string };
}
interface RawVideo {
  id: string;
  snippet?: { title?: string; channelTitle?: string; channelId?: string; publishedAt?: string; description?: string; thumbnails?: Thumbs; liveBroadcastContent?: string };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  status?: { embeddable?: boolean };
}
interface RawChannel {
  id: string;
  snippet?: { title?: string; description?: string; thumbnails?: Thumbs };
  statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
  brandingSettings?: { image?: { bannerExternalUrl?: string } };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
}

const num = (s: string | undefined) => (s === undefined ? undefined : Number(s));
const thumb = (t: Thumbs | undefined, id?: string) =>
  t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "");

function toCard(v: RawVideo): VideoCard {
  return {
    id: v.id,
    title: v.snippet?.title ?? "",
    channel: v.snippet?.channelTitle ?? "",
    channelId: v.snippet?.channelId ?? "",
    thumb: thumb(v.snippet?.thumbnails, v.id),
    duration: formatDuration(v.contentDetails?.duration),
    views: num(v.statistics?.viewCount),
    published: v.snippet?.publishedAt,
    live: v.snippet?.liveBroadcastContent === "live",
  };
}

/** Full details for up to 50 ids (1 quota unit), in the same order, embeddable ones only. */
async function videosById(ids: string[]): Promise<RawVideo[]> {
  if (!ids.length) return [];
  const data = await api<{ items?: RawVideo[] }>("videos", { part: "snippet,contentDetails,statistics,status", id: ids.slice(0, 50).join(","), maxResults: "50" });
  const byId = new Map((data.items ?? []).map((v) => [v.id, v]));
  return ids.flatMap((id) => {
    const v = byId.get(id);
    return v && v.status?.embeddable !== false ? [v] : [];
  });
}

// ---------------------------------------------------------------- Daily search budget
// A search costs 100 of the 10,000 daily units, and every new search text
// misses the cache. So one person with a script could use up the whole day's
// quota for everyone. Searches that really reach YouTube are counted per day
// (Pacific time, when YouTube resets the quota), for the whole site and per
// visitor, in KV so every copy of the Worker sees the same numbers.
const SITE_SEARCHES_PER_DAY = 85; // leaves ~1,500 units for videos, comments, channels
const VISITOR_SEARCHES_PER_DAY = 30;
/** The visitor (IP) behind the current request; set by the API route. */
export const ytVisitor = new AsyncLocalStorage<string>();
const spent = new Map<string, number>();

async function count(key: string): Promise<number> {
  const kv = (await sharedGet<number>(key)) ?? 0;
  return Math.max(kv, spent.get(key) ?? 0);
}

async function spendSearch(): Promise<void> {
  const day = new Date(Date.now() - 8 * 3600_000).toISOString().slice(0, 10);
  const site = `budget:${day}`;
  const mine = `budget:${day}:${ytVisitor.getStore() ?? "server"}`;
  const [a, b] = await Promise.all([count(site), count(mine)]);
  if (a >= SITE_SEARCHES_PER_DAY) throw new YouTubeError("Searching is resting until tomorrow (daily limit). Saved songs and videos still play.", "quota");
  if (b >= VISITOR_SEARCHES_PER_DAY) throw new YouTubeError("You've done a lot of searching today. Try again tomorrow.", "quota");
  if (spent.size > 2000) spent.clear();
  spent.set(site, a + 1);
  spent.set(mine, b + 1);
  await Promise.all([sharedPut(site, a + 1, 2 * 86400), sharedPut(mine, b + 1, 2 * 86400)]);
}

async function searchIds(params: Record<string, string | undefined>): Promise<{ ids: string[]; next?: string }> {
  await spendSearch();
  const data = await api<{ items?: Array<{ id?: { videoId?: string } }>; nextPageToken?: string }>("search", {
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    safeSearch: "strict",
    maxResults: "24",
    regionCode: REGION(),
    relevanceLanguage: "en",
    ...params,
  });
  return { ids: (data.items ?? []).flatMap((i) => (i.id?.videoId ? [i.id.videoId] : [])), next: data.nextPageToken };
}

// ---------------------------------------------------------------- Public functions

export async function searchVideos(q: string, pageToken?: string): Promise<VideoPage<VideoCard>> {
  const query = q.trim().slice(0, 100);
  return cached(`search:${query.toLowerCase()}:${pageToken ?? ""}`, 6 * 3600, async () => {
    const { ids, next } = await searchIds({ q: query, pageToken });
    return { items: (await videosById(ids)).map(toCard), next };
  });
}

/**
 * The home feed: a topic chip's search ("For you" is a general learning search).
 * (YouTube's Education chart is nearly empty in most regions, so it isn't used.)
 */
export async function homeFeed(topic: string, pageToken?: string): Promise<VideoPage<VideoCard>> {
  const t = VIDEO_TOPICS.find((x) => x.id === topic) ?? VIDEO_TOPICS[0];
  return searchVideos(t.query ?? "learn something new explained", pageToken);
}

export async function videoDetails(id: string): Promise<VideoDetails> {
  return cached(`video:${id}`, 2 * 3600, async () => {
    const [v] = await videosById([id]);
    if (!v) throw new YouTubeError("That video can't be played here.", "not_found");
    const card = toCard(v);
    let channelThumb: string | undefined;
    let subscribers: number | undefined;
    if (card.channelId) {
      const ch = await api<{ items?: RawChannel[] }>("channels", { part: "snippet,statistics", id: card.channelId });
      const c = ch.items?.[0];
      channelThumb = thumb(c?.snippet?.thumbnails);
      subscribers = c?.statistics?.hiddenSubscriberCount ? undefined : num(c?.statistics?.subscriberCount);
    }
    return {
      ...card,
      description: v.snippet?.description ?? "",
      likes: num(v.statistics?.likeCount),
      comments: num(v.statistics?.commentCount),
      channelThumb,
      subscribers,
    };
  });
}

/** Newest uploads of a channel (2 quota units: playlistItems + videos). */
async function channelUploads(channelId: string, max = 25): Promise<RawVideo[]> {
  if (!/^UC[A-Za-z0-9_-]{20,}$/.test(channelId)) return [];
  const pl = await api<{ items?: Array<{ contentDetails?: { videoId?: string } }> }>("playlistItems", {
    part: "contentDetails",
    playlistId: `UU${channelId.slice(2)}`,
    maxResults: String(max),
  });
  return videosById((pl.items ?? []).flatMap((i) => (i.contentDetails?.videoId ? [i.contentDetails.videoId] : [])));
}

/**
 * "Up next": more videos from the same channel. That costs 2 quota units,
 * where a search would cost 100 for every video someone opens.
 */
export async function relatedVideos(id: string): Promise<VideoCard[]> {
  const v = await videoDetails(id);
  return cached(`related:${v.channelId}`, 6 * 3600, async () => (await channelUploads(v.channelId)).map(toCard)).then((list) =>
    list.filter((x) => x.id !== id).slice(0, 20),
  );
}

export async function channelPage(channelId: string, pageToken?: string): Promise<{ channel: ChannelInfo; videos: VideoPage<VideoCard> }> {
  return cached(`channel:${channelId}:${pageToken ?? ""}`, 6 * 3600, async () => {
    const ch = await api<{ items?: RawChannel[] }>("channels", { part: "snippet,statistics,brandingSettings,contentDetails", id: channelId });
    const c = ch.items?.[0];
    if (!c) throw new YouTubeError("That channel wasn't found.", "not_found");
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    let videos: VideoPage<VideoCard> = { items: [] };
    if (uploads) {
      const pl = await api<{ items?: Array<{ contentDetails?: { videoId?: string } }>; nextPageToken?: string }>("playlistItems", {
        part: "contentDetails",
        playlistId: uploads,
        maxResults: "24",
        pageToken,
      });
      const ids = (pl.items ?? []).flatMap((i) => (i.contentDetails?.videoId ? [i.contentDetails.videoId] : []));
      videos = { items: (await videosById(ids)).map(toCard), next: pl.nextPageToken };
    }
    return {
      channel: {
        id: c.id,
        title: c.snippet?.title ?? "",
        description: c.snippet?.description ?? "",
        thumb: thumb(c.snippet?.thumbnails),
        banner: c.brandingSettings?.image?.bannerExternalUrl,
        subscribers: c.statistics?.hiddenSubscriberCount ? undefined : num(c.statistics?.subscriberCount),
        videoCount: num(c.statistics?.videoCount),
      },
      videos,
    };
  });
}

export async function videoComments(id: string, pageToken?: string): Promise<VideoPage<CommentItem>> {
  return cached(`comments:${id}:${pageToken ?? ""}`, 2 * 3600, async () => {
    try {
      const data = await api<{
        items?: Array<{
          id: string;
          snippet?: {
            totalReplyCount?: number;
            topLevelComment?: { snippet?: { authorDisplayName?: string; authorProfileImageUrl?: string; textOriginal?: string; likeCount?: number; publishedAt?: string } };
          };
        }>;
        nextPageToken?: string;
      }>("commentThreads", { part: "snippet", videoId: id, order: "relevance", maxResults: "20", textFormat: "plainText", pageToken });
      return {
        items: (data.items ?? []).map((t) => {
          const c = t.snippet?.topLevelComment?.snippet;
          return {
            id: t.id,
            author: c?.authorDisplayName ?? "",
            authorThumb: c?.authorProfileImageUrl ?? "",
            text: (c?.textOriginal ?? "").slice(0, 2000),
            likes: c?.likeCount ?? 0,
            published: c?.publishedAt ?? "",
            replies: t.snippet?.totalReplyCount ?? 0,
          };
        }),
        next: data.nextPageToken,
      };
    } catch (e) {
      // Comments turned off on a video come back as 403/404: show none.
      if (e instanceof YouTubeError && e.kind !== "quota") return { items: [] };
      throw e;
    }
  });
}

// ---------------------------------------------------------------- Music (the Music tab)

const MUSIC_CATEGORY = "10";

function toSong(v: RawVideo): Song {
  const title = v.snippet?.title ?? "";
  const channel = v.snippet?.channelTitle ?? "";
  const art = parseArtTrack(v.snippet?.description ?? "", title, channel);
  const { artist, song } = art ? { artist: art.artists.slice(0, 3).join(", "), song: art.song } : parseSongTitle(title, channel);
  return {
    id: v.id,
    title: song.slice(0, 150),
    artist: artist.slice(0, 80),
    channelId: v.snippet?.channelId ?? "",
    thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
    duration: formatDuration(v.contentDetails?.duration),
  };
}

const audioOnly = (v: RawVideo) =>
  isAudioOnly({ title: v.snippet?.title ?? "", channel: v.snippet?.channelTitle ?? "", description: v.snippet?.description });

/**
 * Songs only: audio versions (no music videos), no live streams, shorts
 * (under a minute) or compilations, and nothing over 15 minutes unless `long`
 * is allowed (study mixes). Repeats of the same song are dropped.
 */
const songsOf = (list: RawVideo[], long = false) => {
  const seen = new Set<string>();
  return list
    .filter((v) => v.snippet?.liveBroadcastContent !== "live" && !NOT_A_SONG.test(v.snippet?.title ?? "") && audioOnly(v))
    .map(toSong)
    .filter((s) => {
      const secs = durationSeconds(s.duration) ?? 0;
      const key = `${s.artist.split(",")[0].trim().toLowerCase()}|${s.title.toLowerCase()}`;
      if (seen.has(key) || secs < 60 || (!long && secs > 15 * 60)) return false;
      seen.add(key);
      return true;
    });
};

/** Words that pull YouTube's automatic song uploads (audio with the album cover) to the top of a search. */
const AUDIO_HINT = '"Provided to YouTube by"';

/** A music search for audio versions only (100 quota units). `days`: only songs out in the last N days. */
async function audioSearch(
  q: string,
  opts: { pageToken?: string; max?: number; popular?: boolean; days?: number; topic?: string } = {},
): Promise<{ list: RawVideo[]; next?: string }> {
  const { ids, next } = await searchIds({
    q: `${q} ${AUDIO_HINT}`.trim().slice(0, 300),
    videoCategoryId: MUSIC_CATEGORY,
    maxResults: String(opts.max ?? 40),
    pageToken: opts.pageToken,
    order: opts.popular ? "viewCount" : undefined,
    topicId: opts.topic,
    publishedAfter: opts.days ? new Date(Math.floor(Date.now() / 86400_000 - opts.days) * 86400_000).toISOString() : undefined,
  });
  return { list: await videosById(ids), next };
}

/** Top songs: the most-played songs that came out in the last six weeks (100 units, cached 6 hours). */
export async function musicTop(pageToken?: string): Promise<VideoPage<Song>> {
  return cached(`music-top5:${REGION()}:${pageToken ?? ""}`, 6 * 3600, async () => {
    const { list, next } = await audioSearch("", { pageToken, popular: true, days: 45 });
    return { items: songsOf(list), next };
  });
}

/** A genre chip: its most-played songs (from the last two years for current genres). */
export async function musicGenre(id: string, pageToken?: string): Promise<VideoPage<Song>> {
  const g = MUSIC_GENRES.find((x) => x.id === id && (x.query || x.topic));
  if (!g) return { items: [] };
  return cached(`music-genre4:${id}:${pageToken ?? ""}`, 12 * 3600, async () => {
    const { list, next } = await audioSearch(g.query ?? "", { pageToken, popular: !g.bestMatch, topic: g.topic, days: g.timeless ? undefined : 730 });
    return { items: songsOf(list, true), next };
  });
}

/** Search songs (audio versions only; 100 quota units, cached 6 hours). Long mixes are kept for study music. */
export async function musicSearch(q: string, pageToken?: string): Promise<VideoPage<Song>> {
  const query = q.trim().slice(0, 100);
  return cached(`music-search4:${query.toLowerCase()}:${pageToken ?? ""}`, 6 * 3600, async () => {
    const { list, next } = await audioSearch(query, { pageToken });
    return { items: songsOf(list, true), next };
  });
}

/**
 * An artist's songs (audio versions only). Their channel's uploads cost 2
 * units; when those are mostly music videos, a search by name fills in.
 */
export async function artistSongs(channelId: string, name?: string): Promise<Song[]> {
  return cached(`music-artist4:${channelId}`, 12 * 3600, async () => {
    // Topic channels (YouTube's automatic artist pages) don't share their uploads: search by name instead.
    let songs = songsOf(await channelUploads(channelId, 50).catch(() => []));
    if (songs.length < 8 && name) {
      const lower = name.toLowerCase();
      const { list } = await audioSearch(`"${name.replace(/"/g, "")}"`, { popular: true });
      const more = songsOf(list).filter((s) => s.artist.toLowerCase().includes(lower));
      const have = new Set(songs.map((s) => s.title.toLowerCase()));
      songs = [...songs, ...more.filter((s) => !have.has(s.title.toLowerCase()))];
    }
    return songs.slice(0, 40);
  });
}

/**
 * Artists similar to `name`, from Deezer's free public artist data (no key;
 * only artist names are used, to choose whose songs to look up). Cached a week.
 */
async function relatedArtists(name: string): Promise<string[]> {
  return cached(`related-artists:${name.toLowerCase()}`, 7 * 86400, async () => {
    try {
      const get = async (url: string) => {
        const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
        return r.ok ? ((await r.json()) as { data?: Array<{ id?: number; name?: string; nb_fan?: number }> }) : {};
      };
      const found = await get(`https://api.deezer.com/search/artist?limit=1&q=${encodeURIComponent(name)}`);
      const id = found.data?.[0]?.id;
      if (!id) return [];
      const rel = await get(`https://api.deezer.com/artist/${id}/related?limit=12`);
      return (rel.data ?? [])
        .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))
        .flatMap((a) => (a.name && a.name.length <= 40 ? [a.name] : []));
    } catch {
      return [];
    }
  });
}

/**
 * "Because you liked / listened to ...": songs by artists similar to this one
 * (Deezer's related artists), or else by artists this artist works
 * with. We read the artist's own songs for the names they feature with, then
 * search those artists' songs (100 units). Cached for a day and shared by
 * everyone, so each artist costs this once a day at most.
 */
export async function similarSongs(artist: string, channelId?: string): Promise<Song[]> {
  const name = artist.trim().slice(0, 80);
  const lower = name.toLowerCase();
  return cached(`music-like7:${lower}`, 24 * 3600, async () => {
    const similar = (await relatedArtists(name)).filter((a) => !a.toLowerCase().includes(lower)).slice(0, 8);
    if (similar.length >= 3) return peerSongs(similar, name);
    let own = channelId ? await artistSongs(channelId, name).catch(() => []) : [];
    if (own.length < 5) own = [...own, ...(await musicSearch(`"${name.replace(/"/g, "")}"`)).items];
    const count = new Map<string, { name: string; n: number }>();
    for (const s of own) {
      for (const a of artistsIn(s)) {
        const key = a.toLowerCase();
        if (key.includes(lower) || lower.includes(key)) continue;
        const hit = count.get(key) ?? { name: a, n: 0 };
        hit.n++;
        count.set(key, hit);
      }
    }
    const peers = [...count.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((p) => p.name);
    return peerSongs(peers, name);
  });
}

/** The most-played songs by any of `peers` (one search, 100 units), at most two per artist, none by `name`. */
async function peerSongs(peers: string[], name: string): Promise<Song[]> {
  if (!peers.length) return [];
  const lower = name.toLowerCase();
  const q = `(${peers.map((p) => `"${p.replace(/"/g, "")}"`).join("|")}) -"${name.replace(/"/g, "")}"`;
  const { list } = await audioSearch(q, { popular: true });
  // At most two songs per main artist, no repeats, and none by the artist you liked.
  const per = new Map<string, number>();
  return songsOf(list).filter((s) => {
    if (s.artist.toLowerCase().includes(lower)) return false;
    const main = s.artist.split(",")[0].trim().toLowerCase();
    const n = per.get(main) ?? 0;
    per.set(main, n + 1);
    return n < 2;
  });
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

/**
 * The audio version of a song. Songs saved before the Music tab went audio
 * only (Liked songs, Jump back in) can be music videos: those are swapped for
 * YouTube's automatic "album cover" upload of the same song. Checking a song
 * costs 1 quota unit, finding its audio version 100; both are cached a month.
 * `song` is null when no audio version exists.
 */
export async function audioVersion(id: string): Promise<{ song: Song | null }> {
  return cached(`audio-of2:${id}`, 30 * 86400, async () => {
    const [v] = await videosById([id]);
    if (!v) return { song: null };
    if (audioOnly(v)) return { song: songsOf([v], true)[0] ?? toSong(v) };
    const parsed = parseSongTitle(v.snippet?.title ?? "", v.snippet?.channelTitle ?? "");
    const main = parsed.artist.split(",")[0].trim();
    // Just the song name: "Despacito ft. Daddy Yankee (Remix)" -> "Despacito".
    const song = parsed.song.replace(/\s*[([].*$/, "").split(/\s+(?:ft\.?|feat\.?|featuring|with|x)\s+/i)[0].trim() || parsed.song;
    const { list } = await audioSearch(`"${song.replace(/"/g, "").slice(0, 60)}" "${main.replace(/"/g, "")}"`, { max: 10 });
    const t = norm(song);
    const a = norm(main).split(" ")[0] ?? "";
    const found = songsOf(list, true);
    const match = found.find((x) => norm(x.title).startsWith(t) && (!a || norm(x.artist).includes(a))) ?? found.find((x) => norm(x.title).startsWith(t));
    return { song: match ?? null };
  });
}
