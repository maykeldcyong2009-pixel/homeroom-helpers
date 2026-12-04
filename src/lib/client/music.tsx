"use client";
/**
 * Music: what's playing (a Spotify link) plus recently played links. Lives
 * in the root layout so the player keeps going while you move between pages.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { type SpotifyLink, spotifyKey } from "@/lib/shared/spotify";
import { useStoredState } from "./store";

export interface MusicItem extends SpotifyLink {
  title?: string;
  /** Cover art from Spotify, for the mini player. */
  thumb?: string;
  addedAt: number;
}

/** small = side panel, big = taller panel with the track list, island = minimized pill. */
export type PlayerView = "small" | "big" | "island";

interface MusicApi {
  current: MusicItem | null;
  recent: MusicItem[];
  view: PlayerView;
  play: (link: SpotifyLink) => void;
  stop: () => void;
  setView: (v: PlayerView) => void;
  forget: (key: string) => void;
}

const NO_ITEMS: MusicItem[] = [];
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

export function MusicProvider({ children }: { children: ReactNode }) {
  const [recent, setRecent] = useStoredState<MusicItem[]>("hh:music:recent", NO_ITEMS);
  const [current, setCurrent] = useState<MusicItem | null>(null);
  const [view, setView] = useState<PlayerView>("small");

  const play = useCallback(
    (link: SpotifyLink) => {
      const key = spotifyKey(link);
      const known = recent.find((r) => spotifyKey(r) === key);
      const item: MusicItem = { type: link.type, id: link.id, title: known?.title, thumb: known?.thumb, addedAt: Date.now() };
      setCurrent(item);
      setView("small");
      setRecent((prev) => [item, ...prev.filter((r) => spotifyKey(r) !== key)].slice(0, 20));
      if (!known?.title || !known?.thumb) {
        fetchInfo(link).then((info) => {
          if (!info.title && !info.thumb) return;
          setRecent((prev) => prev.map((r) => (spotifyKey(r) === key ? { ...r, ...info } : r)));
          setCurrent((c) => (c && spotifyKey(c) === key ? { ...c, ...info } : c));
        });
      }
    },
    [recent, setRecent],
  );

  const forget = useCallback((key: string) => setRecent((prev) => prev.filter((r) => spotifyKey(r) !== key)), [setRecent]);

  const api = useMemo<MusicApi>(
    () => ({ current, recent, view, play, stop: () => setCurrent(null), setView, forget }),
    [current, recent, view, play, forget],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useMusic(): MusicApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMusic must be used inside <MusicProvider>");
  return v;
}
