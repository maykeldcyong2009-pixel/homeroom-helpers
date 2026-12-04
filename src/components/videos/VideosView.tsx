"use client";
/**
 * The /videos page: watch YouTube videos in YouTube's own player. Paste a
 * link, or (when the server has a YouTube key) search. Recently watched
 * videos are kept on this device.
 */
import { Play, Search, Trash2, Youtube } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStoredState } from "@/lib/client/store";
import { parseYouTubeLink, type VideoResult, type YouTubeLink, youTubeEmbedUrl, youTubeKey } from "@/lib/shared/youtube";

interface Watched {
  link: YouTubeLink;
  title?: string;
  channel?: string;
}
const NONE: Watched[] = [];
const IDEAS = ["Algebra basics", "Photosynthesis explained", "World War 2 summary", "How to write an essay", "Python for beginners", "Lofi study music"];

async function fetchTitle(link: YouTubeLink): Promise<{ title?: string; channel?: string }> {
  const page = link.kind === "playlist" ? `https://www.youtube.com/playlist?list=${link.list}` : `https://www.youtube.com/watch?v=${link.id}`;
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`);
    if (!r.ok) return {};
    const j = (await r.json()) as { title?: string; author_name?: string };
    return { title: j.title?.slice(0, 150), channel: j.author_name?.slice(0, 80) };
  } catch {
    return {};
  }
}

export function VideosView() {
  const [recent, setRecent] = useStoredState<Watched[]>("hh:videos:recent", NONE);
  const [now, setNow] = useState<Watched | null>(null);
  const [text, setText] = useState("");
  const [results, setResults] = useState<VideoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState("");
  const [canSearch, setCanSearch] = useState<boolean | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/youtube/search")
      .then((r) => r.json())
      .then((j: { configured?: boolean }) => setCanSearch(!!j.configured))
      .catch(() => setCanSearch(false));
  }, []);

  const watch = (w: Watched) => {
    setNow(w);
    const key = youTubeKey(w.link);
    setRecent((prev) => [w, ...prev.filter((r) => youTubeKey(r.link) !== key)].slice(0, 30));
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!w.title) {
      fetchTitle(w.link).then((info) => {
        if (!info.title) return;
        setRecent((prev) => prev.map((r) => (youTubeKey(r.link) === key ? { ...r, ...info } : r)));
        setNow((n) => (n && youTubeKey(n.link) === key ? { ...n, ...info } : n));
      });
    }
  };

  const search = async (q: string) => {
    setSearching(true);
    setNote("");
    try {
      const r = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
      const j = (await r.json()) as { results?: VideoResult[]; error?: string };
      setResults(j.results ?? []);
      setNote(j.error ?? (j.results?.length ? "" : "No videos found. Try other words."));
    } catch {
      setNote("Search isn't working right now. Paste a link instead.");
    } finally {
      setSearching(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    const link = parseYouTubeLink(q);
    if (link) {
      setText("");
      setNote("");
      watch({ link });
    } else if (canSearch) search(q);
    else setNote("That isn't a YouTube link. Copy one with Share → Copy link on YouTube.");
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center gap-3">
        <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white">
          <Youtube size={24} strokeWidth={1.75} />
        </span>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Videos</h1>
          <p className="text-sm text-ink-soft">Watch lessons, explainers and study music from YouTube.</p>
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="yt-box" className="text-sm font-medium text-white">
          {canSearch ? "Search YouTube or paste a link" : "Paste a YouTube link"}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="yt-box"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={canSearch ? "e.g. how to solve quadratic equations" : "https://www.youtube.com/watch?v=…"}
            autoComplete="off"
            enterKeyHint={canSearch ? "search" : "go"}
            className="min-h-12 flex-1 rounded-xl border border-white/15 bg-panel/70 px-4 text-white placeholder:text-ink-soft/60"
          />
          <button className="btn btn-pencil min-h-12 px-6" disabled={!text.trim() || searching}>
            {canSearch && !parseYouTubeLink(text) ? <Search aria-hidden size={16} /> : <Play aria-hidden size={16} />}
            {searching ? "Searching…" : canSearch && !parseYouTubeLink(text) ? "Search" : "Watch"}
          </button>
        </div>
        <p role="status" className={`min-h-5 text-sm ${note ? "text-apple-dark" : "text-ink-soft"}`}>
          {note || "Videos, Shorts and playlists work. On YouTube: Share → Copy link."}
        </p>
        {canSearch && results.length === 0 && !now && (
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((i) => (
              <button key={i} type="button" className="badge badge-quiet min-h-9 px-3 text-sm hover:text-white" onClick={() => { setText(i); search(i); }}>
                {i}
              </button>
            ))}
          </div>
        )}
      </form>

      <div ref={playerRef} className="scroll-mt-20">
        {now && (
          <div className="flex flex-col gap-2">
            <div className="aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
              <iframe
                key={youTubeKey(now.link)}
                src={youTubeEmbedUrl(now.link)}
                title={now.title ?? "YouTube video"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            </div>
            {now.title && (
              <p className="text-white">
                {now.title}
                {now.channel && <span className="text-sm text-ink-soft"> · {now.channel}</span>}
              </p>
            )}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <section aria-labelledby="results-title" className="flex flex-col gap-3">
          <h2 id="results-title" className="text-lg font-semibold text-white">Results</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => watch({ link: { kind: "video", id: v.id }, title: v.title, channel: v.channel })}
                  className="index-card flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 text-left transition hover:-translate-y-0.5 hover:border-white/25"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.thumb} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                  <span className="p-3">
                    <span className="line-clamp-2 text-sm font-medium text-white">{v.title}</span>
                    <span className="mt-1 block text-xs text-ink-soft">{v.channel}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="recent-videos" className="flex flex-col gap-2">
          <h2 id="recent-videos" className="text-lg font-semibold text-white">Recently watched</h2>
          <ul className="flex flex-col gap-2">
            {recent.map((r) => {
              const key = youTubeKey(r.link);
              const label = r.title ?? (r.link.kind === "playlist" ? "YouTube playlist" : "YouTube video");
              return (
                <li key={key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-panel/60 p-2 pl-4">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-white">{label}</span>
                    {r.channel && <span className="text-xs text-ink-soft">{r.channel}</span>}
                  </span>
                  <button className="btn btn-chalk min-h-10 px-3" onClick={() => watch(r)} aria-label={`Watch ${label}`}>
                    <Play aria-hidden size={16} />
                  </button>
                  <button
                    className="btn btn-ghost min-h-10 px-3"
                    onClick={() => setRecent((prev) => prev.filter((x) => youTubeKey(x.link) !== key))}
                    aria-label={`Remove ${label} from the list`}
                  >
                    <Trash2 aria-hidden size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="text-sm text-ink-soft">
        Videos play in YouTube&apos;s own player, and Safe Search is on for searches. Your watch list is saved on this device only.
      </p>
    </div>
  );
}
