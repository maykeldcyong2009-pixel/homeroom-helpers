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
  addedAt: number;
}

interface MusicApi {
  current: MusicItem | null;
  recent: MusicItem[];
  expanded: boolean;
  play: (link: SpotifyLink) => void;
  stop: () => void;
  setExpanded: (v: boolean) => void;
  forget: (key: string) => void;
}

const NO_ITEMS: MusicItem[] = [];
const Ctx = createContext<MusicApi | null>(null);

/** Spotify's public oEmbed gives the title; if it fails we just show the type. */
async function fetchTitle(link: SpotifyLink): Promise<string | undefined> {
  try {
    const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${link.type}/${link.id}`)}`);
    if (!r.ok) return undefined;
    const j = (await r.json()) as { title?: string };
    return typeof j.title === "string" ? j.title.slice(0, 120) : undefined;
  } catch {
    return undefined;
  }
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const [recent, setRecent] = useStoredState<MusicItem[]>("hh:music:recent", NO_ITEMS);
  const [current, setCurrent] = useState<MusicItem | null>(null);
  const [expanded, setExpanded] = useState(false);

  const play = useCallback(
    (link: SpotifyLink) => {
      const key = spotifyKey(link);
      const known = recent.find((r) => spotifyKey(r) === key);
      const item: MusicItem = { type: link.type, id: link.id, title: known?.title, addedAt: Date.now() };
      setCurrent(item);
      setExpanded(false);
      setRecent((prev) => [item, ...prev.filter((r) => spotifyKey(r) !== key)].slice(0, 20));
      if (!known?.title) {
        fetchTitle(link).then((title) => {
          if (!title) return;
          setRecent((prev) => prev.map((r) => (spotifyKey(r) === key ? { ...r, title } : r)));
          setCurrent((c) => (c && spotifyKey(c) === key ? { ...c, title } : c));
        });
      }
    },
    [recent, setRecent],
  );

  const forget = useCallback((key: string) => setRecent((prev) => prev.filter((r) => spotifyKey(r) !== key)), [setRecent]);

  const api = useMemo<MusicApi>(
    () => ({ current, recent, expanded, play, stop: () => setCurrent(null), setExpanded, forget }),
    [current, recent, expanded, play, forget],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useMusic(): MusicApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMusic must be used inside <MusicProvider>");
  return v;
}
