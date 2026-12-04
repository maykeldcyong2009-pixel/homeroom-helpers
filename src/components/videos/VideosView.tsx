"use client";
/**
 * The /videos page: a small YouTube inside the site. Home feed with topic
 * chips, search, a watch page (player, channel, description, comments,
 * up next with autoplay), channel pages, history and watch later.
 *
 * Videos play in YouTube's own embedded player (youtube-nocookie.com).
 * Lists come from /api/youtube (YouTube Data API, Safe Search strict). The
 * page state lives in the URL: ?v=ID, ?q=search, ?c=CHANNEL, ?t=topic,
 * ?list=PLAYLIST, ?tab=history|later.
 */
import {
  ArrowLeft, Bookmark, BookmarkCheck, Check, ChevronDown, ExternalLink, History, Loader2, MessageSquare,
  RectangleHorizontal, Search, Share2, ThumbsUp, Trash2, X, Youtube,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useStoredState } from "@/lib/client/store";
import {
  type ChannelInfo, type CommentItem, compactCount, parseYouTubeLink, timeAgo, type VideoCard, type VideoDetails,
  type VideoPage, VIDEO_TOPICS, youTubeEmbedUrl,
} from "@/lib/shared/youtube";

const NO_CARDS: VideoCard[] = [];
const videoHref = (id: string) => `/videos?v=${id}`;
const channelHref = (id: string) => `/videos?c=${id}`;

// ---------------------------------------------------------------- Data

async function yt<T>(params: Record<string, string | undefined>): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const r = await fetch(`/api/youtube?${qs}`);
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Videos aren't loading right now. Try again in a minute.");
  return j;
}

/** Is browsing turned on (does the server have a YouTube key)? null while checking. */
function useConfigured(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/youtube?op=status")
      .then((r) => r.json())
      .then((j: { configured?: boolean }) => setOk(!!j.configured))
      .catch(() => setOk(false));
  }, []);
  return ok;
}

/** A list with "Show more". The parent gives it a `key`, so new params start fresh. */
function usePaged<T extends { id: string }>(params: Record<string, string | undefined>) {
  const ref = JSON.stringify(params);
  const [s, setS] = useState<{ items: T[]; next?: string; loading: boolean; error: string }>({ items: [], loading: true, error: "" });
  const fetchPage = useCallback(
    (page?: string) =>
      yt<VideoPage<T>>({ ...(JSON.parse(ref) as Record<string, string>), page }).then(
        (p) =>
          setS((prev) => {
            const base = page ? prev.items : [];
            const seen = new Set(base.map((x) => x.id));
            return { items: [...base, ...p.items.filter((x) => !seen.has(x.id))], next: p.next, loading: false, error: "" };
          }),
        (e: Error) => setS((prev) => ({ ...prev, loading: false, error: e.message })),
      ),
    [ref],
  );
  useEffect(() => {
    fetchPage();
  }, [fetchPage]);
  const more = () => {
    setS((p) => ({ ...p, loading: true, error: "" }));
    fetchPage(s.items.length ? s.next : undefined);
  };
  return { ...s, more };
}

/** The time when the page opened, for "3 days ago" text. */
function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}

function useLibrary() {
  const [history, setHistory] = useStoredState<VideoCard[]>("hh:videos:history", NO_CARDS);
  const [later, setLater] = useStoredState<VideoCard[]>("hh:videos:later", NO_CARDS);
  const addHistory = useCallback((v: VideoCard) => setHistory((prev) => [v, ...prev.filter((x) => x.id !== v.id)].slice(0, 100)), [setHistory]);
  const toggleLater = (v: VideoCard) =>
    setLater((prev) => (prev.some((x) => x.id === v.id) ? prev.filter((x) => x.id !== v.id) : [v, ...prev].slice(0, 100)));
  return { history, setHistory, later, setLater, addHistory, toggleLater };
}

// ---------------------------------------------------------------- Page

export function VideosView() {
  const params = useSearchParams();
  const configured = useConfigured();
  const v = params.get("v");
  const list = params.get("list");
  const q = params.get("q")?.trim() ?? "";
  const c = params.get("c");
  const tab = params.get("tab");
  const topic = params.get("t") ?? "";
  const start = Number(params.get("start")) || undefined;

  let body: ReactNode;
  if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) body = <WatchView key={`v:${v}`} id={v} start={start} configured={configured} />;
  else if (list) body = <PlaylistView list={list} />;
  else if (tab === "history" || tab === "later") body = <LibraryView kind={tab} />;
  else if (configured === false) body = <NoKeyHome />;
  else if (configured === null) body = <GridSkeleton />;
  else if (q) body = <SearchView key={`q:${q}`} q={q} />;
  else if (c) body = <ChannelView key={`c:${c}`} id={c} />;
  else body = <HomeView key={`t:${topic}`} topic={topic} />;

  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <TopBar key={`bar:${q}`} q={q} tab={tab} />
      {body}
      <p className="pt-4 text-center text-xs text-ink-soft/70">Videos and lists come from YouTube and play in YouTube&apos;s own player.</p>
    </div>
  );
}

function TopBar({ q, tab }: { q: string; tab: string | null }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const link = parseYouTubeLink(t);
    setError("");
    if (link?.kind === "video") router.push(`${videoHref(link.id)}${link.start ? `&start=${link.start}` : ""}`);
    else if (link?.kind === "playlist") router.push(`/videos?list=${link.list}`);
    else if (/^https?:\/\//i.test(t)) setError("That link isn't a YouTube video or playlist.");
    else router.push(`/videos?q=${encodeURIComponent(t.slice(0, 100))}`);
  };

  const pill = (active: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm transition ${active ? "bg-white text-black" : "text-ink-soft hover:bg-white/10 hover:text-white"}`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-4">
        <Link href="/videos" className="flex items-center gap-2 pr-2 text-white" aria-label="Videos home">
          <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600">
            <Youtube size={19} strokeWidth={1.9} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Videos</span>
        </Link>
        <nav aria-label="Your videos" className="order-2 ml-auto flex gap-1 sm:order-3 sm:ml-0">
          <Link href="/videos?tab=history" className={pill(tab === "history")}>
            <History aria-hidden size={16} /> <span className="hidden md:inline">History</span>
            <span className="sr-only md:hidden">History</span>
          </Link>
          <Link href="/videos?tab=later" className={pill(tab === "later")}>
            <Bookmark aria-hidden size={16} /> <span className="hidden md:inline">Watch later</span>
            <span className="sr-only md:hidden">Watch later</span>
          </Link>
        </nav>
        <form onSubmit={submit} role="search" className="order-3 flex w-full min-w-0 sm:order-2 sm:mx-auto sm:max-w-2xl">
          <label htmlFor="video-search" className="sr-only">Search videos or paste a YouTube link</label>
          <div className="relative flex min-w-0 flex-1">
            <input
              id="video-search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search or paste a YouTube link"
              autoComplete="off"
              enterKeyHint="search"
              className="min-h-11 w-full min-w-0 rounded-l-full border border-white/15 bg-black/30 pr-10 pl-5 text-white placeholder:text-ink-soft/60 focus:border-blue-400/70"
            />
            {text && (
              <button type="button" onClick={() => setText("")} className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" aria-label="Clear search">
                <X aria-hidden size={16} />
              </button>
            )}
          </div>
          <button className="inline-flex min-h-11 w-16 shrink-0 items-center justify-center rounded-r-full border border-l-0 border-white/15 bg-white/10 text-white hover:bg-white/15" aria-label="Search">
            <Search aria-hidden size={18} />
          </button>
        </form>
      </div>
      {error && <p role="alert" className="text-center text-sm text-apple-dark">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Lists

function HomeView({ topic }: { topic: string }) {
  const feed = usePaged<VideoCard>({ op: "home", topic });
  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0" role="list" aria-label="Topics">
        {VIDEO_TOPICS.map((t) => {
          const active = t.id === topic;
          return (
            <Link
              key={t.id}
              role="listitem"
              href={t.id ? `/videos?t=${t.id}` : "/videos"}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition ${active ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
      <VideoGrid feed={feed} />
    </>
  );
}

function SearchView({ q }: { q: string }) {
  const feed = usePaged<VideoCard>({ op: "search", q });
  const now = useNow();
  if (feed.loading && !feed.items.length) return <RowSkeleton />;
  if (feed.error && !feed.items.length) return <ErrorBox message={feed.error} onRetry={feed.more} />;
  if (!feed.items.length) return <Empty title={`No videos found for "${q}"`} text="Try different words." />;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <h1 className="sr-only">Results for {q}</h1>
      {feed.items.map((v) => (
        <VideoRow key={v.id} v={v} now={now} />
      ))}
      <MoreButton feed={feed} />
    </div>
  );
}

function ChannelView({ id }: { id: string }) {
  const [channel, setChannel] = useState<ChannelInfo | null>(null);
  const [error, setError] = useState("");
  const [first, setFirst] = useState<VideoPage<VideoCard> | null>(null);
  useEffect(() => {
    yt<{ channel: ChannelInfo; videos: VideoPage<VideoCard> }>({ op: "channel", id }).then(
      (r) => {
        setChannel(r.channel);
        setFirst(r.videos);
      },
      (e: Error) => setError(e.message),
    );
  }, [id]);
  const [open, setOpen] = useState(false);

  if (error) return <ErrorBox message={error} />;
  if (!channel || !first) return <GridSkeleton />;
  return (
    <div className="flex flex-col gap-6">
      {channel.banner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${channel.banner}=w1500-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj`} alt="" className="aspect-[6/1] w-full rounded-2xl object-cover" />
      )}
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={channel.thumb} alt="" className="size-20 shrink-0 rounded-full bg-white/10 object-cover sm:size-28" />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{channel.title}</h1>
          <p className="text-sm text-ink-soft">
            {[channel.subscribers !== undefined && `${compactCount(channel.subscribers)} subscribers`, channel.videoCount !== undefined && `${compactCount(channel.videoCount)} videos`].filter(Boolean).join(" · ")}
          </p>
          {channel.description && (
            <button onClick={() => setOpen(!open)} className={`mt-1 max-w-2xl text-left text-sm text-ink-soft hover:text-white ${open ? "whitespace-pre-wrap" : "line-clamp-1"}`}>
              {channel.description}
            </button>
          )}
        </div>
      </div>
      <h2 className="border-b border-white/10 pb-2 text-lg font-semibold text-white">Videos</h2>
      <ChannelUploads id={id} first={first} />
    </div>
  );
}

function ChannelUploads({ id, first }: { id: string; first: VideoPage<VideoCard> }) {
  const [items, setItems] = useState(first.items);
  const [next, setNext] = useState(first.next);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const more = () => {
    setLoading(true);
    setError("");
    yt<{ videos: VideoPage<VideoCard> }>({ op: "channel", id, page: next }).then(
      (r) => {
        setItems((prev) => [...prev, ...r.videos.items.filter((x) => !prev.some((p) => p.id === x.id))]);
        setNext(r.videos.next);
        setLoading(false);
      },
      (e: Error) => {
        setError(e.message);
        setLoading(false);
      },
    );
  };
  return <VideoGrid feed={{ items, next, loading, error, more }} />;
}

function LibraryView({ kind }: { kind: "history" | "later" }) {
  const { history, setHistory, later, setLater } = useLibrary();
  const now = useNow();
  const items = kind === "history" ? history : later;
  const set = kind === "history" ? setHistory : setLater;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold tracking-tight text-white">{kind === "history" ? "History" : "Watch later"}</h1>
        {items.length > 0 && (
          <button
            className="btn btn-ghost min-h-10 px-3 text-sm"
            onClick={() => {
              if (confirm(kind === "history" ? "Clear your watch history on this device?" : "Clear your Watch later list?")) set([]);
            }}
          >
            <Trash2 aria-hidden size={15} /> Clear all
          </button>
        )}
      </div>
      {!items.length ? (
        <Empty
          title={kind === "history" ? "Nothing watched yet" : "Nothing saved yet"}
          text={kind === "history" ? "Videos you watch show up here. It's saved on this device only." : "Tap Save under a video to keep it for later."}
        />
      ) : (
        items.map((v) => (
          <VideoRow key={v.id} v={v} now={now} onRemove={() => set((prev) => prev.filter((x) => x.id !== v.id))} />
        ))
      )}
    </div>
  );
}

function NoKeyHome() {
  const { history } = useLibrary();
  const now = useNow();
  return (
    <div className="flex flex-col gap-6">
      <div className="mx-auto max-w-2xl rounded-2xl border border-blue-400/30 bg-blue-500/10 px-5 py-4 text-sm leading-relaxed text-blue-100">
        <p className="font-medium text-white">Browsing and search aren&apos;t turned on yet</p>
        <p className="mt-1">The site owner needs to add a free YouTube key to switch them on. You can still paste any YouTube link in the box above to watch it here.</p>
      </div>
      {history.length > 0 && (
        <>
          <h2 className="text-lg font-semibold text-white">Watch again</h2>
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
            {history.slice(0, 12).map((v) => (
              <VideoTile key={v.id} v={v} now={now} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type Feed = { items: VideoCard[]; next?: string; loading: boolean; error: string; more: () => void };

function VideoGrid({ feed }: { feed: Feed }) {
  const now = useNow();
  if (feed.loading && !feed.items.length) return <GridSkeleton />;
  if (feed.error && !feed.items.length) return <ErrorBox message={feed.error} onRetry={feed.more} />;
  if (!feed.items.length) return <Empty title="No videos here yet" text="Try another topic or search." />;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
        {feed.items.map((v) => (
          <VideoTile key={v.id} v={v} now={now} />
        ))}
      </div>
      <MoreButton feed={feed} />
    </>
  );
}

function MoreButton({ feed }: { feed: Feed }) {
  if (feed.error) return <ErrorBox message={feed.error} onRetry={feed.more} />;
  if (!feed.next) return null;
  return (
    <div className="flex justify-center">
      <button className="btn btn-chalk min-h-11 px-6" onClick={feed.more} disabled={feed.loading}>
        {feed.loading ? <Loader2 aria-hidden size={16} className="animate-spin" /> : <ChevronDown aria-hidden size={16} />} Show more
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Cards

function Thumb({ v, className = "" }: { v: VideoCard; className?: string }) {
  return (
    <span className={`relative block aspect-video overflow-hidden rounded-xl bg-white/5 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={v.thumb || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
      {v.live ? (
        <span className="absolute right-1.5 bottom-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">LIVE</span>
      ) : (
        v.duration && <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">{v.duration}</span>
      )}
    </span>
  );
}

const meta = (v: VideoCard, now: number) =>
  [v.views !== undefined && `${compactCount(v.views)} views`, v.published && timeAgo(v.published, now)].filter(Boolean).join(" · ");

function VideoTile({ v, now }: { v: VideoCard; now: number }) {
  return (
    <div className="group flex flex-col gap-1.5 sm:gap-3">
      <Link href={videoHref(v.id)} aria-label={v.title}>
        <Thumb v={v} />
      </Link>
      <div className="min-w-0">
        <Link href={videoHref(v.id)} className="line-clamp-2 text-[0.8125rem] font-medium leading-snug text-white hover:underline sm:text-base" tabIndex={-1}>
          {v.title}
        </Link>
        {v.channelId ? (
          <Link href={channelHref(v.channelId)} className="mt-0.5 block truncate text-xs text-ink-soft hover:text-white sm:mt-1 sm:text-sm">
            {v.channel}
          </Link>
        ) : (
          <p className="mt-0.5 truncate text-xs text-ink-soft sm:mt-1 sm:text-sm">{v.channel}</p>
        )}
        <p className="truncate text-xs text-ink-soft sm:text-sm">{meta(v, now)}</p>
      </div>
    </div>
  );
}

function VideoRow({ v, now, onRemove }: { v: VideoCard; now: number; onRemove?: () => void }) {
  return (
    <div className="group flex flex-col gap-3 sm:flex-row sm:gap-4">
      <Link href={videoHref(v.id)} aria-label={v.title} className="sm:w-[min(360px,40%)] sm:shrink-0">
        <Thumb v={v} />
      </Link>
      <div className="flex min-w-0 flex-1 gap-2">
        <div className="min-w-0 flex-1">
          <Link href={videoHref(v.id)} tabIndex={-1} className="line-clamp-2 text-base font-medium leading-snug text-white hover:underline sm:text-lg">
            {v.title}
          </Link>
          <p className="mt-1 text-sm text-ink-soft">{meta(v, now)}</p>
          {v.channelId ? (
            <Link href={channelHref(v.channelId)} className="mt-1 inline-block text-sm text-ink-soft hover:text-white">
              {v.channel}
            </Link>
          ) : (
            <p className="mt-1 text-sm text-ink-soft">{v.channel}</p>
          )}
        </div>
        {onRemove && (
          <button onClick={onRemove} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" aria-label={`Remove ${v.title}`}>
            <X aria-hidden size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

function CompactRow({ v, now, active }: { v: VideoCard; now: number; active?: boolean }) {
  return (
    <Link href={videoHref(v.id)} className={`group flex gap-2 rounded-xl p-1 transition ${active ? "bg-white/10" : "hover:bg-white/5"}`}>
      <Thumb v={v} className="w-40 shrink-0 rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium leading-snug text-white">{v.title}</span>
        <span className="mt-1 block truncate text-xs text-ink-soft">{v.channel}</span>
        <span className="block text-xs text-ink-soft">{meta(v, now)}</span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------- Watch page

async function oEmbedCard(id: string): Promise<VideoCard> {
  const base: VideoCard = { id, title: "YouTube video", channel: "", channelId: "", thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!r.ok) return base;
    const j = (await r.json()) as { title?: string; author_name?: string };
    return { ...base, title: j.title?.slice(0, 150) || base.title, channel: j.author_name?.slice(0, 80) ?? "" };
  } catch {
    return base;
  }
}

function WatchView({ id, start, configured }: { id: string; start?: number; configured: boolean | null }) {
  const router = useRouter();
  const lib = useLibrary();
  const { addHistory } = lib;
  const now = useNow();
  const [video, setVideo] = useState<VideoDetails | VideoCard | null>(null);
  const [related, setRelated] = useState<VideoCard[] | null>(null);
  const [error, setError] = useState("");
  const [theater, setTheater] = useStoredState("hh:videos:theater", false);
  const [autoplay, setAutoplay] = useStoredState("hh:videos:autoplay", true);
  const [copied, setCopied] = useState(false);
  const [more, setMore] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (configured === null) return;
    const load: Promise<{ video: VideoDetails | VideoCard; related: VideoCard[] }> = configured
      ? yt<{ video: VideoDetails; related: VideoCard[] }>({ op: "video", id })
      : oEmbedCard(id).then((video) => ({ video, related: [] }));
    load.then(
      (r) => {
        setVideo(r.video);
        setRelated(r.related);
        addHistory({ id: r.video.id, title: r.video.title, channel: r.video.channel, channelId: r.video.channelId, thumb: r.video.thumb, duration: r.video.duration, views: r.video.views, published: r.video.published });
      },
      (e: Error) => {
        setError(e.message);
        setRelated([]);
        oEmbedCard(id).then(setVideo);
      },
    );
  }, [id, configured, addHistory]);

  // Without a key, "Up next" falls back to your history.
  const upNext = (related?.length ? related : configured === false ? lib.history : []).filter((x) => x.id !== id);
  const nextId = upNext[0]?.id;

  // Autoplay: YouTube's player reports "ended" (state 0) through postMessage.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== frame.current?.contentWindow) return;
      let d: { event?: string; info?: number | { playerState?: number } } = {};
      try {
        d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const ended = (d.event === "onStateChange" && d.info === 0) || (d.event === "infoDelivery" && typeof d.info === "object" && d.info?.playerState === 0);
      if (ended && autoplay && nextId) router.push(videoHref(nextId));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [autoplay, nextId, router]);

  const listen = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const src = `${youTubeEmbedUrl({ kind: "video", id, start })}&autoplay=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
  const details = video && "description" in video ? video : null;
  const saved = lib.later.some((x) => x.id === id);
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;

  const share = async () => {
    try {
      await navigator.clipboard.writeText(watchUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      prompt("Copy this link:", watchUrl);
    }
  };

  const action = "inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-medium text-white transition hover:bg-white/20";

  return (
    <div className={`grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] ${theater ? "" : "xl:grid-cols-[minmax(0,1fr)_420px]"}`}>
      {/* Player: always the first grid item, so theater mode never reloads it. */}
      <div className={`${theater ? "lg:col-span-2" : "lg:col-start-1 lg:row-start-1"}`}>
        <div className={`mx-auto aspect-video w-full overflow-hidden rounded-xl bg-black ${theater ? "max-h-[78vh] max-w-[calc(78vh*16/9)]" : ""}`}>
          <iframe
            ref={frame}
            key={id}
            title={video?.title ?? "YouTube video"}
            src={src}
            onLoad={listen}
            className="size-full"
            style={{ border: 0, colorScheme: "normal" }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-start-2">
        <h1 className="text-lg font-semibold leading-snug text-white sm:text-xl">{video?.title ?? <span className="inline-block h-6 w-2/3 animate-pulse rounded bg-white/10" />}</h1>
        {error && <p className="text-sm text-ink-soft">{error} The video still plays above.</p>}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          {video?.channel && (
            <div className="flex min-w-0 items-center gap-3">
              {details?.channelThumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={details.channelThumb} alt="" className="size-10 shrink-0 rounded-full bg-white/10 object-cover" />
              ) : (
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 font-semibold text-white">
                  {video.channel.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                {video.channelId ? (
                  <Link href={channelHref(video.channelId)} className="block truncate font-medium text-white hover:underline">{video.channel}</Link>
                ) : (
                  <p className="truncate font-medium text-white">{video.channel}</p>
                )}
                {details?.subscribers !== undefined && <p className="text-xs text-ink-soft">{compactCount(details.subscribers)} subscribers</p>}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {details?.likes !== undefined && (
              <span className={`${action} pointer-events-none`} aria-label={`${details.likes.toLocaleString()} likes`}>
                <ThumbsUp aria-hidden size={16} /> {compactCount(details.likes)}
              </span>
            )}
            {video && (
              <button className={action} onClick={() => lib.toggleLater(video)} aria-pressed={saved}>
                {saved ? <BookmarkCheck aria-hidden size={16} /> : <Bookmark aria-hidden size={16} />} {saved ? "Saved" : "Save"}
              </button>
            )}
            <button className={action} onClick={share}>
              {copied ? <Check aria-hidden size={16} /> : <Share2 aria-hidden size={16} />} {copied ? "Copied" : "Share"}
            </button>
            <button className={`${action.replace("inline-flex", "hidden lg:inline-flex")}`} onClick={() => setTheater(!theater)} aria-pressed={theater} title="Theater mode">
              <RectangleHorizontal aria-hidden size={16} /> {theater ? "Default view" : "Theater"}
            </button>
            <a className={action} href={watchUrl} target="_blank" rel="noreferrer" title="Open on YouTube">
              <ExternalLink aria-hidden size={16} /> <span className="sr-only sm:not-sr-only">YouTube</span>
            </a>
          </div>
        </div>

        {details && (
          <div className="rounded-xl bg-white/[0.07] p-3 text-sm text-white">
            <p className="font-medium">
              {[details.views !== undefined && `${details.views.toLocaleString()} views`, details.published && timeAgo(details.published, now)].filter(Boolean).join(" · ")}
            </p>
            {details.description && (
              <>
                <div className={`mt-1 whitespace-pre-wrap break-words text-white/90 ${more ? "" : "line-clamp-3"}`}>
                  <Linkified text={details.description} />
                </div>
                <button className="mt-1 font-medium text-white hover:underline" onClick={() => setMore(!more)}>
                  {more ? "Show less" : "...more"}
                </button>
              </>
            )}
          </div>
        )}

        {details && configured && <Comments key={id} id={id} count={details.comments} now={now} />}
      </div>

      <aside aria-label="Up next" className={`flex min-w-0 flex-col gap-2 ${theater ? "lg:col-start-2 lg:row-start-2" : "lg:col-start-2 lg:row-span-2 lg:row-start-1"}`}>
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-semibold text-white">{related?.length ? `More from ${video?.channel ?? "this channel"}` : "Up next"}</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
            Autoplay
            <input type="checkbox" className="peer sr-only" checked={autoplay} onChange={(e) => setAutoplay(e.target.checked)} />
            <span aria-hidden className="relative h-5 w-9 rounded-full bg-white/20 transition peer-checked:bg-blue-500 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
          </label>
        </div>
        {related === null ? (
          Array.from({ length: 6 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-white/5" />)
        ) : upNext.length ? (
          upNext.map((v) => <CompactRow key={v.id} v={v} now={now} />)
        ) : (
          <p className="px-1 text-sm text-ink-soft">Search for something else to watch next.</p>
        )}
      </aside>
    </div>
  );
}

/** Plain text with web links made clickable (opened in a new tab). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <a key={i} href={p} target="_blank" rel="noreferrer nofollow" className="text-blue-300 hover:underline">
            {p}
          </a>
        ) : (
          p
        ),
      )}
    </>
  );
}

function Comments({ id, count, now }: { id: string; count?: number; now: number }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Comments" className="mt-2 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h2 className="font-semibold text-white">{count !== undefined ? `${count.toLocaleString()} comments` : "Comments"}</h2>
        {!open && count !== 0 && (
          <button className="btn btn-ghost min-h-9 px-3 text-sm" onClick={() => setOpen(true)}>
            <MessageSquare aria-hidden size={15} /> Show comments
          </button>
        )}
      </div>
      {open && <CommentList id={id} now={now} />}
    </section>
  );
}

function CommentList({ id, now }: { id: string; now: number }) {
  const feed = usePaged<CommentItem>({ op: "comments", id });
  if (feed.loading && !feed.items.length) return <Loader2 aria-label="Loading comments" className="animate-spin text-ink-soft" />;
  if (feed.error && !feed.items.length) return <ErrorBox message={feed.error} onRetry={feed.more} />;
  if (!feed.items.length) return <p className="text-sm text-ink-soft">Comments are turned off for this video.</p>;
  return (
    <>
      <ul className="flex flex-col gap-5">
        {feed.items.map((c) => (
          <li key={c.id} className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.authorThumb} alt="" loading="lazy" className="size-9 shrink-0 rounded-full bg-white/10" />
            <div className="min-w-0 text-sm">
              <p className="text-xs text-ink-soft">
                <span className="font-medium text-white">{c.author}</span> · {timeAgo(c.published, now)}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-white/90">{c.text}</p>
              <p className="mt-1 flex items-center gap-3 text-xs text-ink-soft">
                <span className="inline-flex items-center gap-1"><ThumbsUp aria-hidden size={13} /> {compactCount(c.likes)}</span>
                {c.replies > 0 && <span>{c.replies} {c.replies === 1 ? "reply" : "replies"}</span>}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {feed.next && (
        <button className="btn btn-ghost min-h-10 self-start px-4 text-sm" onClick={feed.more} disabled={feed.loading}>
          {feed.loading ? <Loader2 aria-hidden size={15} className="animate-spin" /> : <ChevronDown aria-hidden size={15} />} More comments
        </button>
      )}
    </>
  );
}

function PlaylistView({ list }: { list: string }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      <Link href="/videos" className="inline-flex items-center gap-1.5 self-start text-sm text-ink-soft hover:text-white">
        <ArrowLeft aria-hidden size={15} /> Back to videos
      </Link>
      <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
        <iframe
          title="YouTube playlist"
          src={youTubeEmbedUrl({ kind: "playlist", list })}
          className="size-full"
          style={{ border: 0 }}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <a className="btn btn-ghost min-h-10 self-start px-4 text-sm" href={`https://www.youtube.com/playlist?list=${list}`} target="_blank" rel="noreferrer">
        <ExternalLink aria-hidden size={15} /> Open playlist on YouTube
      </a>
    </div>
  );
}

// ---------------------------------------------------------------- Small states

function GridSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading videos" className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="aspect-video animate-pulse rounded-xl bg-white/[0.06]" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

function RowSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading videos" className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 sm:flex-row sm:gap-4">
          <div className="aspect-video animate-pulse rounded-xl bg-white/[0.06] sm:w-[min(360px,40%)]" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-5 w-4/5 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-2xl border border-white/10 bg-panel/60 px-5 py-6 text-center">
      <p className="text-white">{message}</p>
      <p className="text-sm text-ink-soft">You can still paste a YouTube link in the box above.</p>
      {onRetry && (
        <button className="btn btn-chalk min-h-10 px-5" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2 py-12 text-center">
      <Youtube aria-hidden size={36} strokeWidth={1.5} className="text-ink-soft" />
      <p className="text-lg font-medium text-white">{title}</p>
      <p className="text-sm text-ink-soft">{text}</p>
    </div>
  );
}
