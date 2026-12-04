"use client";
/**
 * Music: what's playing, the queue, recently played and liked songs. Lives in
 * the root layout so the player keeps going while you move between pages.
 *
 * A track is either a Spotify link (Spotify's own player) or a song from the
 * Music tab (a YouTube music video in YouTube's own player).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Song } from "@/lib/shared/music";
import { type SpotifyLink, spotifyKey } from "@/lib/shared/spotify";
import { useStoredState } from "./store";

export interface SpotifyItem extends SpotifyLink {
  source?: "spotify"; // older saved items have no source
  title?: string;
  /** Cover art from Spotify, for the mini player. */
  thumb?: string;
  addedAt: number;
}
export interface SongItem extends Song {
  source: "youtube";
  addedAt: number;
  /** Started by "play my last song" when the site opened: begins at low volume. */
  quiet?: boolean;
}
export type MusicItem = SpotifyItem | SongItem;

export const isSong = (t: MusicItem | null | undefined): t is SongItem => t?.source === "youtube";
export const trackKey = (t: MusicItem) => (isSong(t) ? `yt:${t.id}` : spotifyKey(t));
export const trackTitle = (t: MusicItem) => (isSong(t) ? t.title : t.title);

/** small = side panel, big = taller panel, island = minimized pill. */
export type PlayerView = "small" | "big" | "island";

interface MusicApi {
  current: MusicItem | null;
  recent: MusicItem[];
  liked: Song[];
  queue: Song[];
  view: PlayerView;
  /** Play a Spotify link. */
  play: (link: SpotifyLink) => void;
  /** Play a song; the list it came from becomes the queue. */
  playSong: (song: Song, list?: Song[]) => void;
  next: () => void;
  prev: () => void;
  hasPrev: boolean;
  stop: () => void;
  setView: (v: PlayerView) => void;
  forget: (key: string) => void;
  toggleLike: (song: Song) => void;
  isLiked: (id: string) => boolean;
  /** Start the last song at a low volume when the site opens (muted until a tap if the browser blocks sound). */
  resume: boolean;
  setResume: (on: boolean) => void;
}

/** Volume (0-100) for the song that starts by itself when the site opens. */
export const RESUME_VOLUME = 15;

const NO_ITEMS: MusicItem[] = [];
const NO_SONGS: Song[] = [];
/** Song id -> its audio version (null: none exists). Saved on this device so each song is checked once. */
type AudioMap = Record<string, Song | null>;
const NO_MAP: AudioMap = {};
const Ctx = createContext<MusicApi | null>(null);

/** Spotify's public oEmbed gives the title and cover; if it fails we just show the type. */
async function fetchInfo(link: SpotifyLink): Promise<{ title?: string; thumb?: string }> {
  try {
    const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${link.type}/${link.id}`)}`);
    if (!r.ok) return {};
    const j = (await r.json()) as { title?: string; thumbnail_url?: string };
    const thumb = typeof j.thumbnail_url === "string" && j.thumbnail_url.startsWith("https://") ? j.thumbnail_url : undefined;
    return { title: typeof j.title === "string" ? j.title.slice(0, 120) : undefined, thumb };
  } catch {
    return {};
  }
}

const plainSong = (s: Song): Song => ({ id: s.id, title: s.title, artist: s.artist, channelId: s.channelId, thumb: s.thumb, duration: s.duration });

export function MusicProvider({ children }: { children: ReactNode }) {
  const [recent, setRecent] = useStoredState<MusicItem[]>("hh:music:recent", NO_ITEMS);
  const [liked, setLiked] = useStoredState<Song[]>("hh:music:liked", NO_SONGS);
  const [current, setCurrent] = useState<MusicItem | null>(null);
  const [queue, setQueue] = useState<Song[]>(NO_SONGS);
  const [played, setPlayed] = useState<Song[]>(NO_SONGS); // for "previous"
  const [view, setView] = useState<PlayerView>("small");
  const [resume, setResume] = useStoredState("hh:music:resume", true);
  const [audioMap, setAudioMap] = useStoredState<AudioMap>("hh:music:audio", NO_MAP);
  const live = useRef({ audioMap, current });
  useEffect(() => {
    live.current = { audioMap, current };
  });

  /**
   * Play songs without their music video: swap a song for its audio version
   * (YouTube's "album cover" upload). Songs saved before the Music tab went
   * audio only get fixed in Liked songs and Jump back in too.
   */
  const toAudio = useCallback(
    async (song: Song): Promise<Song> => {
      const known = live.current.audioMap[song.id];
      if (known !== undefined) return known ?? song;
      try {
        const r = await fetch(`/api/youtube?op=music-audio&id=${encodeURIComponent(song.id)}`);
        if (!r.ok) return song; // browsing not set up or out of quota: play it as it is
        const found = ((await r.json()) as { song?: Song | null }).song ?? null;
        const audio = found ? plainSong(found) : null;
        setAudioMap((m) => {
          const keys = Object.keys(m);
          const kept = keys.length > 600 ? Object.fromEntries(keys.slice(-400).map((k) => [k, m[k]])) : m;
          return { ...kept, [song.id]: audio, ...(audio ? { [audio.id]: audio } : {}) };
        });
        if (audio && audio.id !== song.id) {
          setLiked((prev) => (prev.some((x) => x.id === song.id) ? prev.filter((x) => x.id !== audio.id).map((x) => (x.id === song.id ? audio : x)) : prev));
          setRecent((prev) => prev.filter((x) => !(isSong(x) && x.id === audio.id)).map((x) => (isSong(x) && x.id === song.id ? { ...x, ...audio } : x)));
        }
        return audio ?? song;
      } catch {
        return song;
      }
    },
    [setAudioMap, setLiked, setRecent],
  );

  // When the site opens, start the last song right away in the small window,
  // at a low volume. If the browser blocks sound before a tap, the player
  // keeps it muted until the first tap or key press (see MusicDock).
  const resumeTried = useRef(false);
  useEffect(() => {
    if (resumeTried.current) return;
    if (current) {
      resumeTried.current = true;
      return;
    }
    // Only right after the site opens, not when the setting is switched on later.
    if (performance.now() > 8000) {
      resumeTried.current = true;
      return;
    }
    const last = recent.find(isSong);
    if (!resume || !last) return;
    // Wait a moment so saved settings have loaded.
    const t = window.setTimeout(() => {
      resumeTried.current = true;
      void toAudio(last).then((song) => {
        if (live.current.current) return; // something else started meanwhile
        setCurrent({ ...plainSong(song), source: "youtube", quiet: true, addedAt: Date.now() });
        setView("island");
      });
    }, 300);
    return () => window.clearTimeout(t);
  }, [recent, resume, current, toAudio]);

  const remember = useCallback((item: MusicItem) => {
    const key = trackKey(item);
    setRecent((prev) => [item, ...prev.filter((r) => trackKey(r) !== key)].slice(0, 40));
  }, [setRecent]);

  const play = useCallback(
    (link: SpotifyLink) => {
      const key = spotifyKey(link);
      const known = recent.find((r) => !isSong(r) && trackKey(r) === key) as SpotifyItem | undefined;
      const item: SpotifyItem = { source: "spotify", type: link.type, id: link.id, title: known?.title, thumb: known?.thumb, addedAt: Date.now() };
      setCurrent(item);
      setQueue(NO_SONGS);
      setView((v) => (v === "island" ? "small" : v));
      remember(item);
      if (!known?.title || !known?.thumb) {
        fetchInfo(link).then((info) => {
          if (!info.title && !info.thumb) return;
          setRecent((prev) => prev.map((r) => (trackKey(r) === key ? { ...r, ...info } : r)));
          setCurrent((c) => (c && trackKey(c) === key ? { ...c, ...info } : c));
        });
      }
    },
    [recent, remember, setRecent],
  );

  const startToken = useRef(0);
  const start = useCallback(
    (picked: Song, upNext: Song[]) => {
      const n = ++startToken.current;
      void toAudio(picked).then((song) => {
        if (n !== startToken.current) return; // another song was picked meanwhile
        const item: SongItem = { ...plainSong(song), source: "youtube", addedAt: Date.now() };
        const now = live.current.current;
        if (isSong(now)) {
          const was = plainSong(now);
          setPlayed((p) => [...p.slice(-30), was]);
        }
        setCurrent(item);
        setQueue(upNext.map(plainSong));
        // A minimized player stays minimized: the island just shows the new song.
        remember(item);
      });
    },
    [toAudio, remember],
  );

  const playSong = useCallback(
    (song: Song, list?: Song[]) => {
      const i = list ? list.findIndex((s) => s.id === song.id) : -1;
      start(song, i >= 0 && list ? list.slice(i + 1) : []);
    },
    [start],
  );

  const next = useCallback(() => {
    const [first, ...rest] = queue;
    if (first) return start(first, rest);
    // Queue finished: keep going with more from the same artist.
    if (!isSong(current) || !current.channelId) return;
    const cur = current;
    fetch(`/api/youtube?op=music-artist&id=${encodeURIComponent(cur.channelId)}&n=${encodeURIComponent(cur.artist.split(/\s*,\s*/)[0])}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j: { items?: Song[] }) => {
        const heard = new Set([cur.id, ...played.map((s) => s.id)]);
        const fresh = (j.items ?? []).filter((s) => !heard.has(s.id));
        if (fresh.length) start(fresh[0], fresh.slice(1));
      })
      .catch(() => {});
  }, [queue, current, played, start]);

  const prev = useCallback(() => {
    const last = played[played.length - 1];
    if (!last) return;
    setPlayed((p) => p.slice(0, -1));
    const item: SongItem = { ...last, source: "youtube", addedAt: Date.now() };
    setQueue((q) => (isSong(current) ? [plainSong(current), ...q] : q));
    setCurrent(item);
    remember(item);
  }, [played, current, remember]);

  const forget = useCallback((key: string) => setRecent((prev) => prev.filter((r) => trackKey(r) !== key)), [setRecent]);
  const toggleLike = useCallback(
    (song: Song) => setLiked((prev) => (prev.some((s) => s.id === song.id) ? prev.filter((s) => s.id !== song.id) : [plainSong(song), ...prev].slice(0, 500))),
    [setLiked],
  );

  const api = useMemo<MusicApi>(
    () => ({
      current, recent, liked, queue, view, play, playSong, next, prev, hasPrev: played.length > 0,
      stop: () => {
        setCurrent(null);
        setQueue(NO_SONGS);
      },
      setView, forget, toggleLike,
      isLiked: (id: string) => liked.some((s) => s.id === id),
      resume,
      setResume,
    }),
    [current, recent, liked, queue, view, play, playSong, next, prev, played.length, forget, toggleLike, resume, setResume],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useMusic(): MusicApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMusic must be used inside <MusicProvider>");
  return v;
}
