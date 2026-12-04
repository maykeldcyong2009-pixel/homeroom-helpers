"use client";
/**
 * The /music page: a small music app. Home ("For you" with songs related to
 * what you last played, top songs, genres), search, artist pages, liked songs
 * and your Spotify links. Songs play in the player at the side (MusicDock),
 * which keeps going on every page.
 *
 * State lives in the URL: ?q=search, ?g=genre, ?a=CHANNEL&n=name, ?tab=liked|spotify.
 */
import { Heart, Link2, Loader2, Music, Pause, Play, Search, Shuffle, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { isSong, type MusicItem, trackKey, useMusic } from "@/lib/client/music";
import { MUSIC_GENRES, parseSongTitle, type Song } from "@/lib/shared/music";
import { parseSpotifyLink, SPOTIFY_TYPE_LABEL } from "@/lib/shared/spotify";
import { parseYouTubeLink, type VideoPage } from "@/lib/shared/youtube";
import { Equalizer } from "./MusicDock";

/** The main artist of a song ("A, B" -> "A"; "ft." was already turned into a comma). */
const mainArtist = (s: { artist: string }) => s.artist.split(/\s*,\s*/)[0] || s.artist;
const artistHref = (s: Song) => `/music?a=${s.channelId}&n=${encodeURIComponent(mainArtist(s))}`;

// ---------------------------------------------------------------- Data

async function yt<T>(params: Record<string, string | undefined>): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const r = await fetch(`/api/youtube?${qs}`);
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Music isn't loading right now. Try again in a minute.");
  return j;
}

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

/** Loads a song list once (the parent gives it a `key`), with "Show more" when there are more pages. */
function useSongs(params: Record<string, string | undefined>) {
  const ref = JSON.stringify(params);
  const [s, setS] = useState<{ items: Song[]; next?: string; loading: boolean; error: string }>({ items: [], loading: true, error: "" });
  const fetchPage = useCallback(
    (page?: string) =>
      yt<VideoPage<Song>>({ ...(JSON.parse(ref) as Record<string, string>), page }).then(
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

// ---------------------------------------------------------------- Page

export function MusicView() {
  const params = useSearchParams();
  const configured = useConfigured();
  const q = params.get("q")?.trim() ?? "";
  const g = params.get("g") ?? "";
  const a = params.get("a");
  const n = params.get("n") ?? "";
  const tab = params.get("tab");

  let body: ReactNode;
  if (tab === "spotify") body = <SpotifyTab />;
  else if (tab === "liked") body = <LikedView />;
  else if (configured === false) body = <NoKeyHome />;
  else if (configured === null) body = <ListSkeleton />;
  else if (q) body = <SearchView key={`q:${q}`} q={q} />;
  else if (a) body = <ArtistView key={`a:${a}`} id={a} name={n} />;
  else body = <HomeView key={`g:${g}`} genre={g} />;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-6">
      <TopBar key={`bar:${q}`} q={q} tab={tab} />
      {body}
      <p className="pt-2 text-center text-xs text-ink-soft/70">Songs come from YouTube and play in YouTube&apos;s player. Spotify links play in Spotify&apos;s player.</p>
    </div>
  );
}

function TopBar({ q, tab }: { q: string; tab: string | null }) {
  const router = useRouter();
  const { play, playSong } = useMusic();
  const [text, setText] = useState(q);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setError("");
    const spotify = parseSpotifyLink(t);
    if (spotify) {
      setText("");
      return play(spotify);
    }
    const yt = parseYouTubeLink(t);
    if (yt?.kind === "video") {
      setText("");
      const fallback: Song = { id: yt.id, title: "YouTube song", artist: "", channelId: "", thumb: `https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg` };
      try {
        const r = await fetch(`/api/youtube?op=video&id=${yt.id}`);
        const j = (await r.json()) as { video?: { title: string; channel: string; channelId: string; duration?: string } };
        if (!j.video) return playSong(fallback);
        const { artist, song } = parseSongTitle(j.video.title, j.video.channel);
        return playSong({ ...fallback, title: song, artist, channelId: j.video.channelId, duration: j.video.duration });
      } catch {
        return playSong(fallback);
      }
    }
    if (/^https?:\/\//i.test(t)) return setError("That link isn't a Spotify or YouTube link.");
    router.push(`/music?q=${encodeURIComponent(t.slice(0, 100))}`);
  };

  const pill = (active: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm transition ${active ? "bg-white text-black" : "text-ink-soft hover:bg-white/10 hover:text-white"}`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-4">
        <Link href="/music" className="flex items-center gap-2 pr-2 text-white" aria-label="Music home">
          <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600">
            <Music size={18} strokeWidth={1.9} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Music</span>
        </Link>
        <nav aria-label="Your music" className="order-2 ml-auto flex gap-1 sm:order-3 sm:ml-0">
          <Link href="/music?tab=liked" className={pill(tab === "liked")}>
            <Heart aria-hidden size={16} /> <span className="hidden md:inline">Liked songs</span>
            <span className="sr-only md:hidden">Liked songs</span>
          </Link>
          <Link href="/music?tab=spotify" className={pill(tab === "spotify")}>
            <Link2 aria-hidden size={16} /> <span className="hidden md:inline">Spotify links</span>
            <span className="sr-only md:hidden">Spotify links</span>
          </Link>
        </nav>
        <form onSubmit={submit} role="search" className="order-3 flex w-full min-w-0 sm:order-2 sm:mx-auto sm:max-w-xl">
          <label htmlFor="music-search" className="sr-only">Search songs and artists, or paste a Spotify or YouTube link</label>
          <div className="relative flex min-w-0 flex-1">
            <Search aria-hidden size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-soft" />
            <input
              id="music-search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Songs, artists, or paste a Spotify link"
              autoComplete="off"
              enterKeyHint="search"
              className="min-h-11 w-full min-w-0 rounded-full border border-white/15 bg-black/30 pr-10 pl-11 text-white placeholder:text-ink-soft/60 focus:border-blue-400/70"
            />
            {text && (
              <button type="button" onClick={() => setText("")} className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" aria-label="Clear search">
                <X aria-hidden size={16} />
              </button>
            )}
          </div>
        </form>
      </div>
      {error && <p role="alert" className="text-center text-sm text-apple-dark">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Home

function HomeView({ genre }: { genre: string }) {
  const g = MUSIC_GENRES.find((x) => x.id === genre) ?? MUSIC_GENRES[0];
  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0" role="list" aria-label="Genres">
        {MUSIC_GENRES.map((x) => {
          const active = x.id === g.id;
          return (
            <Link
              key={x.id}
              role="listitem"
              href={x.id ? `/music?g=${x.id}` : "/music"}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition ${active ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              {x.label}
            </Link>
          );
        })}
      </div>
      {g.id === "" ? <ForYou /> : g.id === "top" ? <SongPage title="Top songs right now" params={{ op: "music-top" }} numbered /> : <SongPage title={g.label} params={{ op: "music-genre", g: g.id }} />}
    </>
  );
}

/** The first `n` different main artists in a list of songs. */
function artistsOf(list: Song[], n: number, skip: string[] = []): Song[] {
  const out: Song[] = [];
  for (const s of list) {
    if (!s.artist) continue;
    const main = mainArtist(s);
    if (skip.includes(main) || out.some((x) => x.artist === main)) continue;
    out.push({ ...s, artist: main });
    if (out.length === n) break;
  }
  return out;
}

function ForYou() {
  const { recent, liked } = useMusic();
  // Songs like the ones you liked come first, then like what you played lately.
  const fromLikes = artistsOf(liked, 2);
  const fromPlays = artistsOf(recent.filter(isSong), 2, fromLikes.map((a) => a.artist));
  const shelves: Array<{ a: Song; why: string }> = [];
  for (let i = 0; i < 2; i++) {
    if (fromLikes[i]) shelves.push({ a: fromLikes[i], why: "Because you liked" });
    if (fromPlays[i]) shelves.push({ a: fromPlays[i], why: "Because you listened to" });
  }
  const more = fromLikes[0] ?? fromPlays[0];
  return (
    <div className="flex flex-col gap-9">
      {recent.length > 0 && <JumpBackIn items={recent.slice(0, 8)} />}
      {shelves.slice(0, 1).map(({ a, why }) => (
        <SongRowFetch key={`like:${a.artist}`} title={`${why} ${a.artist}`} params={{ op: "music-like", artist: a.artist, id: a.channelId }} />
      ))}
      {more?.channelId && <SongRowFetch key={`more:${more.channelId}`} title={`More from ${more.artist}`} href={artistHref(more)} params={{ op: "music-artist", id: more.channelId, n: more.artist }} />}
      {shelves.slice(1, 3).map(({ a, why }) => (
        <SongRowFetch key={`like:${a.artist}`} title={`${why} ${a.artist}`} params={{ op: "music-like", artist: a.artist, id: a.channelId }} />
      ))}
      {!shelves.length && (
        <p className="rounded-2xl border border-white/10 bg-panel/50 px-5 py-4 text-sm text-ink-soft">
          Play or like a few songs (tap the heart) and this page fills up with music like what you enjoy.
        </p>
      )}
      <SongPage title="Top songs right now" params={{ op: "music-top" }} numbered limit={10} moreHref="/music?g=top" />
      <ResumeSetting />
    </div>
  );
}

/** Recently played tiles, like a "jump back in" shelf. */
function JumpBackIn({ items }: { items: MusicItem[] }) {
  const { current, play, playSong } = useMusic();
  const songs = items.filter(isSong);
  return (
    <section aria-labelledby="jump-title" className="flex flex-col gap-3">
      <h2 id="jump-title" className="text-lg font-semibold text-white sm:text-xl">Jump back in</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((r) => {
          const playing = current && trackKey(current) === trackKey(r);
          const label = r.title ?? (isSong(r) ? "Song" : SPOTIFY_TYPE_LABEL[r.type]);
          return (
            <button
              key={trackKey(r)}
              data-plays-music
              onClick={() => (isSong(r) ? playSong(r, songs) : play(r))}
              className={`group flex items-center gap-3 overflow-hidden rounded-lg text-left transition ${playing ? "bg-white/20" : "bg-white/[0.08] hover:bg-white/15"}`}
            >
              {r.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumb} alt="" className="size-14 shrink-0 object-cover" />
              ) : (
                <span className="flex size-14 shrink-0 items-center justify-center bg-gradient-to-br from-violet-600 to-blue-600">
                  <Music aria-hidden size={20} className="text-white" />
                </span>
              )}
              <span className="min-w-0 flex-1 py-1">
                <span className="block truncate text-sm font-semibold text-white">{label}</span>
                <span className="block truncate text-xs text-ink-soft">{isSong(r) ? r.artist : `Spotify ${SPOTIFY_TYPE_LABEL[r.type].toLowerCase()}`}</span>
              </span>
              <span className="pr-3">{playing ? <Equalizer /> : <Play aria-hidden size={16} className="text-white opacity-0 transition group-hover:opacity-100" />}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** A horizontal shelf of songs loaded from the server. */
function SongRowFetch({ title, params, href }: { title: string; params: Record<string, string>; href?: string }) {
  const [items, setItems] = useState<Song[] | null>(null);
  const ref = JSON.stringify(params);
  useEffect(() => {
    yt<{ items: Song[] }>(JSON.parse(ref) as Record<string, string>).then(
      (r) => setItems(r.items),
      () => setItems([]),
    );
  }, [ref]);
  if (items && !items.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold text-white sm:text-xl">{title}</h2>
        {href && (
          <Link href={href} className="shrink-0 text-sm font-medium text-ink-soft hover:text-white hover:underline">
            Show all
          </Link>
        )}
      </div>
      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin] sm:mx-0 sm:px-0">
        {items
          ? items.slice(0, 16).map((s) => <SongCard key={s.id} song={s} list={items} />)
          : Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="w-40 shrink-0">
                <div className="aspect-square animate-pulse rounded-lg bg-white/[0.06]" />
                <div className="mt-2 h-3.5 w-4/5 animate-pulse rounded bg-white/[0.06]" />
              </div>
            ))}
      </div>
    </section>
  );
}

/** A song list (top songs, genre, search) with "Show more". */
function SongPage({ title, params, numbered, limit, moreHref }: { title: string; params: Record<string, string | undefined>; numbered?: boolean; limit?: number; moreHref?: string }) {
  const feed = useSongs(params);
  const items = limit ? feed.items.slice(0, limit) : feed.items;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold text-white sm:text-xl">{title}</h2>
        {moreHref && feed.items.length > 0 && (
          <Link href={moreHref} className="shrink-0 text-sm font-medium text-ink-soft hover:text-white hover:underline">
            Show all
          </Link>
        )}
      </div>
      {feed.loading && !feed.items.length ? (
        <ListSkeleton />
      ) : feed.error && !feed.items.length ? (
        <ErrorBox message={feed.error} onRetry={feed.more} />
      ) : !items.length ? (
        <p className="text-sm text-ink-soft">No songs found. Try other words.</p>
      ) : (
        <>
          <SongList songs={items} numbered={numbered} />
          {!limit && feed.next && (
            <button className="btn btn-chalk min-h-11 self-center px-6" onClick={feed.more} disabled={feed.loading}>
              {feed.loading && <Loader2 aria-hidden size={16} className="animate-spin" />} Show more
            </button>
          )}
          {!limit && feed.error && <ErrorBox message={feed.error} onRetry={feed.more} />}
        </>
      )}
    </section>
  );
}

function SearchView({ q }: { q: string }) {
  return <SongPage title={`Songs for "${q}"`} params={{ op: "music-search", q }} />;
}

function ArtistView({ id, name }: { id: string; name: string }) {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [error, setError] = useState("");
  const { playSong } = useMusic();
  useEffect(() => {
    yt<{ items: Song[] }>({ op: "music-artist", id, n: name }).then(
      (r) => setSongs(r.items),
      (e: Error) => setError(e.message),
    );
  }, [id, name]);
  const artist = name || songs?.[0]?.artist || "Artist";
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-end gap-5 rounded-2xl bg-gradient-to-br from-violet-700/50 via-indigo-800/30 to-blue-700/40 p-5 sm:p-8">
        {songs?.[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={songs[0].thumb} alt="" className="size-24 shrink-0 rounded-full object-cover shadow-2xl sm:size-36" />
        ) : (
          <span className="size-24 shrink-0 animate-pulse rounded-full bg-white/10 sm:size-36" />
        )}
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-ink-soft uppercase">Artist</p>
          <h1 className="truncate text-3xl font-bold tracking-tight text-white sm:text-5xl">{artist}</h1>
          {songs && songs.length > 0 && (
            <div className="mt-4 flex gap-2">
              <button data-plays-music className="btn btn-pencil min-h-11 px-6" onClick={() => playSong(songs[0], songs)}>
                <Play aria-hidden size={16} /> Play
              </button>
              <button data-plays-music className="btn btn-chalk min-h-11 px-4" onClick={() => playShuffled(songs, playSong)} aria-label="Shuffle play">
                <Shuffle aria-hidden size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white sm:text-xl">Songs</h2>
        {error ? <ErrorBox message={error} /> : songs ? songs.length ? <SongList songs={songs} /> : <p className="text-sm text-ink-soft">No songs found for this artist.</p> : <ListSkeleton />}
      </section>
      {artist !== "Artist" && <SongRowFetch title="Fans also like" params={{ op: "music-like", artist, id }} />}
    </div>
  );
}

function playShuffled(songs: Song[], playSong: (s: Song, list?: Song[]) => void) {
  const list = [...songs];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (list[0]) playSong(list[0], list);
}

function LikedView() {
  const { liked, playSong } = useMusic();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end gap-5 rounded-2xl bg-gradient-to-br from-pink-600/40 via-violet-700/40 to-blue-700/40 p-5 sm:p-8">
        <span aria-hidden className="flex size-24 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 shadow-2xl sm:size-36">
          <Heart size={44} className="fill-white text-white" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-ink-soft uppercase">Playlist</p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Liked songs</h1>
          <p className="mt-1 text-sm text-ink-soft">{liked.length} {liked.length === 1 ? "song" : "songs"} · saved on this device</p>
          {liked.length > 0 && (
            <div className="mt-4 flex gap-2">
              <button data-plays-music className="btn btn-pencil min-h-11 px-6" onClick={() => playSong(liked[0], liked)}>
                <Play aria-hidden size={16} /> Play
              </button>
              <button data-plays-music className="btn btn-chalk min-h-11 px-4" onClick={() => playShuffled(liked, playSong)} aria-label="Shuffle play">
                <Shuffle aria-hidden size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
      {liked.length ? (
        <SongList songs={liked} />
      ) : (
        <p className="text-center text-sm text-ink-soft">Tap the heart next to a song to save it here.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Song pieces

function SongList({ songs, numbered }: { songs: Song[]; numbered?: boolean }) {
  const { current, playSong, toggleLike, isLiked } = useMusic();
  return (
    <ol className="flex flex-col">
      {songs.map((s, i) => {
        const playing = isSong(current) && current.id === s.id;
        const liked = isLiked(s.id);
        return (
          <li key={s.id} className={`group flex items-center gap-3 rounded-lg px-2 py-1.5 transition ${playing ? "bg-white/10" : "hover:bg-white/5"}`}>
            <span className="hidden w-6 shrink-0 text-center text-sm text-ink-soft tabular-nums sm:block">
              {playing ? <Equalizer /> : numbered ? i + 1 : <Play aria-hidden size={14} className="mx-auto opacity-40 group-hover:opacity-100" />}
            </span>
            <button data-plays-music onClick={() => playSong(s, songs)} className="shrink-0" aria-label={`Play ${s.title} by ${s.artist}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.thumb} alt="" loading="lazy" className="size-11 rounded-md object-cover" />
            </button>
            <span className="min-w-0 flex-1">
              <button data-plays-music onClick={() => playSong(s, songs)} tabIndex={-1} className={`block max-w-full truncate text-left font-medium ${playing ? "text-blue-300" : "text-white"}`}>
                {s.title}
              </button>
              {s.channelId ? (
                <Link href={artistHref(s)} className="block max-w-full truncate text-sm text-ink-soft hover:text-white hover:underline">{s.artist}</Link>
              ) : (
                <span className="block truncate text-sm text-ink-soft">{s.artist}</span>
              )}
            </span>
            <button onClick={() => toggleLike(s)} aria-pressed={liked} aria-label={liked ? `Remove ${s.title} from Liked songs` : `Add ${s.title} to Liked songs`} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white">
              <Heart aria-hidden size={17} className={liked ? "fill-white text-white" : ""} />
            </button>
            <span className="hidden w-12 shrink-0 text-right text-sm text-ink-soft tabular-nums sm:block">{s.duration ?? ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

function SongCard({ song, list }: { song: Song; list: Song[] }) {
  const { current, playSong } = useMusic();
  const playing = isSong(current) && current.id === song.id;
  return (
    <div className="group w-32 shrink-0 sm:w-40">
      <button data-plays-music onClick={() => playSong(song, list)} className="relative block w-full overflow-hidden rounded-lg" aria-label={`Play ${song.title} by ${song.artist}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={song.thumb} alt="" loading="lazy" className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105" />
        <span className={`absolute right-2 bottom-2 flex size-11 items-center justify-center rounded-full bg-white text-black shadow-lg transition ${playing ? "opacity-100" : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
          {playing ? <Pause aria-hidden size={18} /> : <Play aria-hidden size={18} className="ml-0.5" />}
        </span>
      </button>
      <p className={`mt-2 truncate text-sm font-medium ${playing ? "text-blue-300" : "text-white"}`}>{song.title}</p>
      {song.channelId ? (
        <Link href={artistHref(song)} className="block truncate text-xs text-ink-soft hover:text-white hover:underline">{song.artist}</Link>
      ) : (
        <p className="truncate text-xs text-ink-soft">{song.artist}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Spotify links + settings

function SpotifyTab() {
  const { current, recent, play, forget } = useMusic();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const spotify = recent.filter((r) => !isSong(r));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const link = parseSpotifyLink(text);
    if (!link) {
      setError("That doesn't look like a Spotify link. Copy one with Share → Copy link in Spotify.");
      return;
    }
    setError("");
    setText("");
    play(link);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Spotify links</h1>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="spotify-link" className="text-sm font-medium text-white">Paste a Spotify link</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="spotify-link"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="https://open.spotify.com/playlist/…"
            inputMode="url"
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby="spotify-help"
            className="min-h-12 flex-1 rounded-xl border border-white/15 bg-panel/70 px-4 text-white placeholder:text-ink-soft/60"
          />
          <button data-plays-music className="btn btn-pencil min-h-12 px-6" disabled={!text.trim()}>
            <Play aria-hidden size={16} /> Play
          </button>
        </div>
        <p id="spotify-help" className={`text-sm ${error ? "text-apple-dark" : "text-ink-soft"}`} role={error ? "alert" : undefined}>
          {error || "Songs, albums, playlists, artists and podcasts all work. In Spotify: Share → Copy link."}
        </p>
      </form>

      {spotify.length > 0 && (
        <section aria-labelledby="recent-title" className="flex flex-col gap-2">
          <h2 id="recent-title" className="text-lg font-semibold text-white">Recently played</h2>
          <ul className="flex flex-col gap-2">
            {spotify.map((r) => {
              if (isSong(r)) return null;
              const key = trackKey(r);
              const playing = current && trackKey(current) === key;
              const label = r.title ?? SPOTIFY_TYPE_LABEL[r.type];
              return (
                <li key={key} className="flex items-center gap-3 rounded-xl border border-white/10 bg-panel/60 p-2 pl-2">
                  {r.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.thumb} alt="" className="size-11 shrink-0 rounded-md object-cover" />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-violet-600 to-blue-600">
                      <Music aria-hidden size={18} className="text-white" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-white">{label}</span>
                    <span className="text-xs text-ink-soft">{SPOTIFY_TYPE_LABEL[r.type]}{playing ? " · playing now" : ""}</span>
                  </span>
                  <button data-plays-music className="btn btn-chalk min-h-10 px-3" onClick={() => play(r)} aria-label={`Play ${label}`}>
                    <Play aria-hidden size={16} />
                  </button>
                  <button className="btn btn-ghost min-h-10 px-3" onClick={() => forget(key)} aria-label={`Remove ${label} from the list`}>
                    <Trash2 aria-hidden size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="rounded-2xl border border-white/10 bg-panel/50 p-4 text-sm leading-relaxed text-ink-soft">
        <p className="font-medium text-white">Good to know</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>This uses Spotify&apos;s own player. Log in to Spotify in this browser to hear full songs; otherwise Spotify plays 30-second previews.</li>
          <li>Your recent list is saved on this device only.</li>
        </ul>
      </div>
      <ResumeSetting />
    </div>
  );
}

function ResumeSetting() {
  const { resume, setResume } = useMusic();
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-panel/50 p-4 text-sm">
      <input type="checkbox" className="peer sr-only" checked={resume} onChange={(e) => setResume(e.target.checked)} />
      <span aria-hidden className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-white/20 transition peer-checked:bg-blue-500 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
      <span>
        <span className="block font-medium text-white">Play my last song when I open the site</span>
        <span className="text-ink-soft">It plays right away at a low volume in the small player. If your browser blocks sound until you tap, it plays muted and the sound comes on with your first tap or key press. Works for songs from this tab, not Spotify links.</span>
      </span>
    </label>
  );
}

// ---------------------------------------------------------------- Small states

function NoKeyHome() {
  const { recent } = useMusic();
  return (
    <div className="flex flex-col gap-8">
      <div className="rounded-2xl border border-blue-400/30 bg-blue-500/10 px-5 py-4 text-sm leading-relaxed text-blue-100">
        <p className="font-medium text-white">Song browsing isn&apos;t turned on yet</p>
        <p className="mt-1">The site owner needs to add a free YouTube key. You can still paste Spotify links (Spotify links tab) or YouTube links in the search box.</p>
      </div>
      {recent.length > 0 && <JumpBackIn items={recent.slice(0, 8)} />}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading songs" className="flex flex-col gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-1.5">
          <div className="h-11 w-[4.5rem] animate-pulse rounded-md bg-white/[0.06]" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-panel/60 px-5 py-6 text-center">
      <p className="text-white">{message}</p>
      <p className="text-sm text-ink-soft">Spotify links still work in the Spotify links tab.</p>
      {onRetry && (
        <button className="btn btn-chalk min-h-10 px-5" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
