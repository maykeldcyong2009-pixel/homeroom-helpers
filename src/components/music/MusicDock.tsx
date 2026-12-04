"use client";
/**
 * The music player. It floats at the bottom right of every page; grab its top
 * bar to move it anywhere, and drag the corner handle to make it any size
 * (double-click the bar to put both back). It can also be made bigger or
 * smaller with a button, or minimized into a "dynamic island" at the top.
 *
 * It's one element that changes shape, so the player inside is never reloaded
 * and the music keeps going on every page and in every view. Spotify links
 * minimize into a small black pill. Songs from the Music tab play in YouTube's
 * player, which YouTube requires to stay visible (at least 200 x 200 px), so
 * their island is a wider black capsule that shows the song's cover (the
 * player itself) with the song name and controls, and keeps playing.
 */
import {
  ChevronDown, ChevronUp, ExternalLink, GripHorizontal, Heart, Maximize2, Minimize2, Music, Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { isSong, type MusicItem, RESUME_VOLUME, useMusic } from "@/lib/client/music";
import { useStoredState } from "@/lib/client/store";
import { SPOTIFY_TYPE_LABEL, spotifyEmbedUrl, spotifyOpenUrl } from "@/lib/shared/spotify";

const SPOTIFY_HEIGHT = { small: 152, big: 352 } as const;
type Pos = { x: number; y: number } | null;
const NO_POS: Pos = null;
const EDGE = 8;
/** A size the listener picked with the corner handle: the panel's width and the video/player height. */
type Size = { w: number; h: number };
/** Separate sizes for the full player and the minimized song window (mini: island width + square cover size). */
type Sizes = { full?: Size; mini?: Size };
/** The island's text and buttons need this much room beside the cover. */
const ISLAND_INFO = 166;
const ISLAND_TOP = 72;
const NO_SIZES: Sizes = {};
/** Which corner the resize handle sits in: the one facing the middle of the screen (never top-right, where Close is). */
type Corner = "tl" | "bl" | "br";
function pickCorner(r: DOMRect): Corner {
  const right = r.left + r.width / 2 > window.innerWidth / 2;
  const low = r.top + r.height / 2 > window.innerHeight / 2;
  return right ? (low ? "tl" : "bl") : "br";
}
const CORNER_CLASS: Record<Corner, string> = {
  tl: "top-0 left-0 items-start justify-start",
  bl: "bottom-0 left-0 items-end justify-start",
  br: "bottom-0 right-0 items-end justify-end",
};
const CORNER_ICON: Record<Corner, string> = { tl: "rotate-180", bl: "-scale-x-100", br: "" };

const iconBtn = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white";

function clampPos(p: { x: number; y: number }, w: number, h: number) {
  return {
    x: Math.round(Math.min(Math.max(EDGE, p.x), Math.max(EDGE, window.innerWidth - w - EDGE))),
    y: Math.round(Math.min(Math.max(EDGE, p.y), Math.max(EDGE, window.innerHeight - h - EDGE))),
  };
}

export function MusicDock() {
  const music = useMusic();
  const { current, view, setView, stop } = music;
  const [pos, setPos] = useStoredState<Pos>("hh:music:pos", NO_POS);
  const [sizes, setSizes] = useStoredState<Sizes>("hh:music:size", NO_SIZES);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const box = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);
  const [corner, setCorner] = useState<Corner>("tl");
  const grow = useRef<{
    x: number; y: number; w: number; h: number; chrome: number; right: number; bottom: number; left: number; top: number;
    id: number; mode: keyof Sizes; minW: number; minH: number; corner: Corner;
  } | null>(null);

  // Keep a moved player on screen when the window or the player changes size.
  useEffect(() => {
    const el = box.current;
    if (!el || !pos || view === "island") return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const c = clampPos(pos, r.width, r.height);
      if (c.x !== pos.x || c.y !== pos.y) setPos(c);
      if (!grow.current) setCorner(pickCorner(r));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [pos, view, setPos, current]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a") || e.button !== 0) return;
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = box.current?.getBoundingClientRect();
    if (!d || d.id !== e.pointerId || !r) return;
    setPos(clampPos({ x: e.clientX - d.dx, y: e.clientY - d.dy }, r.width, r.height));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    const r = box.current?.getBoundingClientRect();
    if (r) setCorner(pickCorner(r));
  };

  if (!current) return null;
  const song = isSong(current);
  const island = view === "island" && !song; // Spotify: the pill at the top
  const mini = view === "island" && song; // song: a small video window that keeps playing
  const title = current.title ?? (isSong(current) ? "Song" : SPOTIFY_TYPE_LABEL[current.type]);
  const moved = !!pos && !island && !mini;
  const mode: keyof Sizes = "full";
  const size = island || mini ? undefined : sizes.full;

  const handleCorner: Corner = moved ? corner : "tl"; // docked at the bottom right: grow up and left

  // Corner handle: drag to make the player any size. The opposite corner stays
  // put. YouTube's player has to stay at least 200 x 200, Spotify's 250 wide.
  const onGrowDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = box.current?.getBoundingClientRect();
    const media = box.current?.querySelector("[data-media]")?.getBoundingClientRect();
    if (!r || !media) return;
    grow.current = {
      x: e.clientX, y: e.clientY, w: r.width, h: media.height, chrome: r.height - media.height,
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      id: e.pointerId, mode, corner: handleCorner,
      minW: song ? 260 : 270, minH: song ? 200 : 80,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setResizing(true);
  };
  const onGrowMove = (e: React.PointerEvent) => {
    const g = grow.current;
    if (!g || g.id !== e.pointerId) return;
    const fromLeft = g.corner !== "br";
    const fromTop = g.corner === "tl";
    // Room between the fixed corner and the edge of the screen.
    const maxW = Math.max(g.minW, (fromLeft ? g.right : window.innerWidth - g.left) - EDGE);
    const maxH = Math.max(g.minH, (fromTop ? g.bottom : window.innerHeight - g.top) - EDGE - g.chrome);
    const dx = (e.clientX - g.x) * (fromLeft ? -1 : 1);
    const dy = (e.clientY - g.y) * (fromTop ? -1 : 1);
    const w = Math.round(Math.min(maxW, Math.max(g.minW, g.w + dx)));
    const h = Math.round(Math.min(maxH, Math.max(g.minH, g.h + dy)));
    setSizes((s) => ({ ...s, [g.mode]: { w, h } }));
    setPos({ x: Math.round(fromLeft ? g.right - w : g.left), y: Math.round(fromTop ? g.bottom - h - g.chrome : g.top) });
  };
  const onGrowUp = (e: React.PointerEvent) => {
    if (grow.current?.id !== e.pointerId) return;
    grow.current = null;
    setResizing(false);
  };

  // Island resize handle (bottom right). The island stays centred, so moving the
  // handle sideways grows both sides; down/up makes the cover (YouTube's player,
  // at least 200 x 200) bigger or smaller.
  const onIslandDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = box.current?.getBoundingClientRect();
    const media = box.current?.querySelector("[data-media]")?.getBoundingClientRect();
    if (!r || !media) return;
    grow.current = {
      x: e.clientX, y: e.clientY, w: r.width, h: media.height, chrome: 0, left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      id: e.pointerId, mode: "mini", corner: "br", minW: 200 + ISLAND_INFO, minH: 200,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setResizing(true);
  };
  const onIslandMove = (e: React.PointerEvent) => {
    const g = grow.current;
    if (!g || g.id !== e.pointerId) return;
    const maxW = window.innerWidth - 16;
    const maxC = Math.max(200, Math.min(480, window.innerHeight - ISLAND_TOP - 40, maxW - ISLAND_INFO));
    const c = Math.round(Math.min(maxC, Math.max(200, g.h + (e.clientY - g.y))));
    const w = Math.round(Math.min(maxW, Math.max(c + ISLAND_INFO, g.w + (e.clientX - g.x) * 2)));
    setSizes((s) => ({ ...s, mini: { w, h: c } }));
  };
  const busy = dragging || resizing;
  const miniSize = mini ? sizes.mini : undefined;

  const place = island
    ? "top-[4.5rem] left-1/2 h-10 w-[min(17rem,calc(100vw-2rem))] -translate-x-1/2 rounded-full bg-black shadow-[0_8px_30px_rgb(0_0_0/0.6)] ring-1 ring-white/10"
    : mini
    ? "top-[4.5rem] left-1/2 w-[min(25rem,calc(100vw-1rem))] -translate-x-1/2 rounded-[2.25rem] bg-black p-2 shadow-[0_14px_44px_rgb(0_0_0/0.75)] ring-1 ring-white/10"
    : `${moved ? "" : "right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))]"} rounded-[1.4rem] border border-white/10 bg-[#0a0a0a]/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl ${
        size ? "max-w-[calc(100vw-1rem)]" : `w-[calc(100vw-1.5rem)] ${view === "big" ? (song ? "sm:w-[28rem]" : "sm:w-[26rem]") : song ? "sm:w-[24rem]" : "sm:w-[22rem]"}`
      } ${busy ? "select-none shadow-[0_20px_60px_rgb(0_0_0/0.7)] ring-2 ring-white/30" : ""} ${dragging ? "cursor-grabbing" : ""} ${resizing ? "cursor-nwse-resize" : ""}`;

  return (
    <>
      {/* On phones the panel sits at the bottom, so leave room for it there. */}
      {!island && !mini && !moved && <div aria-hidden className="sm:hidden" style={{ height: song ? 300 : SPOTIFY_HEIGHT[view === "big" ? "big" : "small"] + 64 }} />}

      <section
        ref={box}
        aria-label={`Music player: ${title}`}
        className={`fixed z-40 overflow-hidden ${busy ? "" : "transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"} ${place}`}
        style={{
          ...(moved ? { left: pos.x, top: pos.y } : {}),
          ...(size ? { width: size.w } : {}),
          ...(miniSize ? { width: `min(${miniSize.w}px, calc(100vw - 1rem))` } : {}),
        }}
      >
        {island && <Island item={current} onOpen={() => setView("small")} />}

        {/* Top bar: grab here to move the player */}
        <div
          className={`flex touch-none items-center gap-1 px-1 pb-1.5 text-xs text-ink-soft ${island || mini ? "hidden" : ""} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={() => {
            setPos(null);
            setSizes(NO_SIZES);
          }}
          title="Drag to move. Double-click to put it back."
        >
          <GripHorizontal aria-hidden size={14} className={`shrink-0 opacity-60 ${handleCorner === "tl" ? "invisible" : ""}`} />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-white">{title}</span>
            {isSong(current) && !mini && <span> · {current.artist}</span>}
          </span>
          <a
            href={isSong(current) ? `https://www.youtube.com/watch?v=${current.id}` : spotifyOpenUrl(current)}
            target="_blank"
            rel="noreferrer"
            className={`${iconBtn} ${mini ? "hidden" : ""}`}
            aria-label={song ? "Open on YouTube" : "Open in Spotify"}
            title={song ? "Open on YouTube" : "Open in Spotify"}
          >
            <ExternalLink aria-hidden size={15} />
          </a>
          <button type="button" onClick={() => {
              setSizes(NO_SIZES);
              setView(view === "big" ? "small" : "big");
            }} className={`${iconBtn} ${mini ? "hidden" : ""}`} aria-label={view === "big" ? "Make player smaller" : "Make player bigger"} title={view === "big" ? "Smaller" : "Bigger"}>
            {view === "big" ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
          </button>
          {mini ? (
            <button type="button" onClick={() => setView("small")} className={iconBtn} aria-label="Open the full player" title="Open">
              <Maximize2 aria-hidden size={15} />
            </button>
          ) : (
            <button type="button" onClick={() => setView("island")} className={iconBtn} aria-label="Minimize player" title="Minimize">
              <Minimize2 aria-hidden size={15} />
            </button>
          )}
          <button type="button" onClick={stop} className={iconBtn} aria-label="Close player" title="Close">
            <X aria-hidden size={16} />
          </button>
        </div>

        {isSong(current) ? <SongPlayer key={current.id} mini={mini} mediaHeight={size?.h} cover={miniSize?.h} still={resizing} /> : <SpotifyPlayer island={island} mediaHeight={size?.h} />}

        {/* Corner handle: drag to resize */}
        {!island && !mini && (
          <span
            role="presentation"
            title="Drag to resize"
            onPointerDown={onGrowDown}
            onPointerMove={onGrowMove}
            onPointerUp={onGrowUp}
            onPointerCancel={onGrowUp}
            className={`absolute z-10 flex size-7 touch-none p-1.5 text-white/45 hover:text-white ${CORNER_CLASS[handleCorner]} ${handleCorner === "bl" ? "cursor-nesw-resize" : "cursor-nwse-resize"}`}
          >
            <svg aria-hidden viewBox="0 0 10 10" className={`size-2.5 ${CORNER_ICON[handleCorner]}`}>
              <path d="M9 1 1 9M9 5 5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
        )}
        {/* Island resize handle: drag to make the minimized player bigger or smaller, double-click to reset */}
        {mini && (
          <span
            role="presentation"
            title="Drag to resize. Double-click to reset."
            onPointerDown={onIslandDown}
            onPointerMove={onIslandMove}
            onPointerUp={onGrowUp}
            onPointerCancel={onGrowUp}
            onDoubleClick={() => setSizes((s) => ({ ...s, mini: undefined }))}
            className="absolute right-2.5 bottom-2.5 z-10 flex size-7 cursor-nwse-resize touch-none items-end justify-end p-1.5 text-white/45 hover:text-white"
          >
            <svg aria-hidden viewBox="0 0 10 10" className="size-2.5">
              <path d="M9 1 1 9M9 5 5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
        )}
      </section>
    </>
  );
}

function Island({ item, onOpen }: { item: MusicItem; onOpen: () => void }) {
  const title = item.title ?? (isSong(item) ? "Song" : SPOTIFY_TYPE_LABEL[item.type]);
  return (
    <button type="button" onClick={onOpen} className="flex h-full w-full items-center gap-2.5 pr-4 pl-1.5 text-left" aria-label={`Open music player. Playing: ${title}`}>
      {item.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumb} alt="" className="size-7 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600">
          <Music aria-hidden size={14} className="text-white" />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-white">{title}</span>
      <Equalizer />
    </button>
  );
}

function SpotifyPlayer({ island, mediaHeight }: { island: boolean; mediaHeight?: number }) {
  const { current, view } = useMusic();
  if (!current || isSong(current)) return null;
  const height = mediaHeight ?? SPOTIFY_HEIGHT[view === "big" ? "big" : "small"];
  return (
    // The Spotify player stays mounted (just hidden) while minimized, so the music never stops.
    <div
      data-media
      className={`overflow-hidden rounded-xl bg-[#0a0a0a] ${mediaHeight ? "" : "transition-[height] duration-500"} ${island ? "pointer-events-none absolute h-0 w-px opacity-0" : ""}`}
      style={island ? undefined : { height }}
      aria-hidden={island || undefined}
    >
      <iframe
        key={`${current.type}:${current.id}`}
        title={`Spotify player: ${current.title ?? SPOTIFY_TYPE_LABEL[current.type]}`}
        src={spotifyEmbedUrl(current)}
        width="100%"
        height={height}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        tabIndex={island ? -1 : undefined}
        // Matching color-scheme stops the browser from painting a white
        // backdrop behind the player (the thin white lines at the corners).
        style={{ colorScheme: "light", border: 0, display: "block", borderRadius: 12 }}
      />
    </div>
  );
}

/** A song from the Music tab, in YouTube's player, with next/previous/like and the queue. */
function SongPlayer({ mini, mediaHeight, cover, still }: { mini: boolean; mediaHeight?: number; cover?: number; still?: boolean }) {
  const { current, view, setView, stop, queue, next, prev, hasPrev, playSong, toggleLike, isLiked } = useMusic();
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(true);
  // Our own seek bar and volume (YouTube's controls are switched off).
  const [time, setTime] = useState({ at: 0, len: 0 });
  const [volume, setVolume] = useState<{ level: number; muted: boolean } | null>(null);
  const seeking = useRef(false);
  const quiet = isSong(current) && !!current.quiet;
  const ready = useRef(false); // the player has answered
  const tapped = useRef(false); // the visitor has tapped or pressed a key since the song started
  const quietDone = useRef(false);
  const state = useRef<{ playing?: number; muted?: boolean }>({});

  const command = useCallback((func: "playVideo" | "pauseVideo" | "setVolume" | "unMute" | "mute" | "seekTo", args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }, []);

  // The "welcome back" song loads muted (so it never starts with a loud
  // blast), then right away tries to turn the sound on at a low volume. Some
  // browsers only allow sound after a tap: then it keeps playing muted and
  // the sound comes on with the visitor's first tap or key press.
  const loud = useCallback(() => {
    command("setVolume", [RESUME_VOLUME]);
    command("unMute");
    command("playVideo");
  }, [command]);
  const turnUp = useCallback(() => {
    if (quietDone.current || !ready.current) return;
    if (tapped.current) {
      quietDone.current = true;
      loud();
      return;
    }
    loud();
    window.setTimeout(() => {
      if (quietDone.current) return;
      const s = state.current;
      if (s.playing === 1 && s.muted === false) {
        quietDone.current = true; // the browser allowed sound
      } else {
        command("mute"); // blocked: keep playing silently until a tap
        command("playVideo");
      }
    }, 1500);
  }, [command, loud]);

  useEffect(() => {
    if (!quiet) return;
    // Only these count as a "real" tap for the browser's sound rules (a
    // finger's pointerdown doesn't; its pointerup / touchend does).
    const types = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
    const off = () => types.forEach((t) => window.removeEventListener(t, on, true));
    function on(e: Event) {
      if (e.type === "pointerdown" && (e as PointerEvent).pointerType !== "mouse") return;
      if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") return;
      tapped.current = true;
      off();
      turnUp();
    }
    types.forEach((t) => window.addEventListener(t, on, true));
    return off;
  }, [quiet, turnUp]);

  // When a song ends, play the next one.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== frame.current?.contentWindow) return;
      let d: { event?: string; info?: number | { playerState?: number; muted?: boolean; currentTime?: number; duration?: number; volume?: number } } = {};
      try {
        d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const was = state.current.playing;
      if (d.event === "onStateChange" && typeof d.info === "number") state.current.playing = d.info;
      if (d.event === "infoDelivery" && d.info && typeof d.info === "object") {
        if (typeof d.info.playerState === "number") state.current.playing = d.info.playerState;
        if (typeof d.info.muted === "boolean") state.current.muted = d.info.muted;
        const { currentTime: at, duration: len, volume: level, muted } = d.info;
        if (!seeking.current && (typeof at === "number" || typeof len === "number")) {
          setTime((t) => ({ at: typeof at === "number" ? at : t.at, len: typeof len === "number" && len > 0 ? len : t.len }));
        }
        if (typeof level === "number" || typeof muted === "boolean") {
          setVolume((v) => ({ level: typeof level === "number" ? level : (v?.level ?? 100), muted: typeof muted === "boolean" ? muted : (v?.muted ?? false) }));
        }
      }
      const now = state.current.playing;
      if (now !== was && (now === 1 || now === 2)) setPlaying(now === 1);
      if (d.event && !ready.current) {
        ready.current = true;
        if (quiet) turnUp();
      }
      const ended = (d.event === "onStateChange" && d.info === 0) || (d.event === "infoDelivery" && typeof d.info === "object" && d.info?.playerState === 0);
      if (ended) next();
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [next, quiet, turnUp]);

  if (!isSong(current)) return null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const liked = isLiked(current.id);
  const ctl = "inline-flex size-10 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent";
  const toggle = () => {
    command(playing ? "pauseVideo" : "playVideo");
    setPlaying(!playing);
  };
  const PlayIcon = playing ? Pause : Play;

  return (
    <div className={mini ? "flex items-stretch gap-3" : ""}>
      {/* Minimized (the island): the player shrinks to 200 x 200, YouTube's smallest allowed size, and keeps playing. */}
      <div
        data-media
        className={`overflow-hidden bg-black ${mediaHeight ? "w-full rounded-xl" : `${still ? "" : "transition-all duration-500"} ${mini ? "size-[200px] shrink-0 rounded-[1.75rem]" : "aspect-video min-h-[200px] w-full rounded-xl"}`}`}
        style={mediaHeight ? { height: mediaHeight } : mini && cover ? { width: cover, height: cover } : undefined}
      >
        <iframe
          ref={frame}
          title={`Now playing: ${current.title} by ${current.artist}`}
          src={`https://www.youtube-nocookie.com/embed/${current.id}?autoplay=1${quiet ? "&mute=1" : ""}&enablejsapi=1&playsinline=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&rel=0&modestbranding=1&origin=${encodeURIComponent(origin)}`}
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*")}
          className="size-full"
          style={{ border: 0, display: "block" }}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        />
      </div>
      {!mini && (
        <div className="flex items-center gap-2 px-1 pt-2 text-[11px] text-ink-soft tabular-nums">
          <span className="w-9 text-right">{clock(time.at)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(time.len))}
            step={1}
            value={Math.min(Math.round(time.at), Math.round(time.len) || 1)}
            onPointerDown={() => (seeking.current = true)}
            onChange={(e) => {
              const at = Number(e.target.value);
              setTime((t) => ({ ...t, at }));
              command("seekTo", [at, true]);
            }}
            onPointerUp={() => (seeking.current = false)}
            onKeyUp={() => (seeking.current = false)}
            className="h-1 min-w-0 flex-1 cursor-pointer accent-white"
            aria-label="Song position"
            aria-valuetext={`${clock(time.at)} of ${clock(time.len)}`}
          />
          <span className="w-9">{time.len ? clock(time.len) : "-:--"}</span>
        </div>
      )}
      <div className={`flex items-center gap-1 px-1 pt-1 ${mini ? "hidden" : ""}`}>
        <button type="button" className={ctl} onClick={prev} disabled={!hasPrev} aria-label="Previous song">
          <SkipBack aria-hidden size={18} />
        </button>
        <button type="button" className={ctl} onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          <PlayIcon aria-hidden size={18} />
        </button>
        <button type="button" className={ctl} onClick={next} aria-label="Next song">
          <SkipForward aria-hidden size={18} />
        </button>
        <span className="min-w-0 flex-1 truncate px-1 text-xs text-ink-soft">{queue[0] ? `Next: ${queue[0].title}` : "Then: more from this artist"}</span>
        {volume && (
          // Phones use their own volume buttons, so this shows on bigger screens only.
          <span className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white"
              onClick={() => {
                command(volume.muted ? "unMute" : "mute");
                setVolume({ ...volume, muted: !volume.muted });
              }}
              aria-label={volume.muted ? "Unmute" : "Mute"}
            >
              {volume.muted || volume.level === 0 ? <VolumeX aria-hidden size={16} /> : volume.level < 50 ? <Volume1 aria-hidden size={16} /> : <Volume2 aria-hidden size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volume.muted ? 0 : volume.level}
              onChange={(e) => {
                const level = Number(e.target.value);
                command("setVolume", [level]);
                if (volume.muted) command("unMute");
                setVolume({ level, muted: false });
              }}
              className="h-1 w-16 cursor-pointer accent-white"
              aria-label="Volume"
            />
          </span>
        )}
        <button type="button" className={ctl} onClick={() => toggleLike(current)} aria-pressed={liked} aria-label={liked ? "Remove from Liked songs" : "Add to Liked songs"}>
          <Heart aria-hidden size={18} className={liked ? "fill-white text-white" : ""} />
        </button>
      </div>
      {mini && (
        <div className="flex min-w-0 flex-1 flex-col py-1.5 pr-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[11px] font-medium tracking-wide text-ink-soft uppercase">
              {playing ? <Equalizer /> : <Pause aria-hidden size={12} />} {playing ? "Playing" : "Paused"}
            </span>
            <button type="button" onClick={stop} className="-mt-1 -mr-1 inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" aria-label="Close player" title="Close">
              <X aria-hidden size={16} />
            </button>
          </div>
          <button type="button" onClick={() => setView("small")} className="mt-1.5 min-w-0 text-left" aria-label={`Open the full player: ${current.title} by ${current.artist}`}>
            <span className={`${cover && cover > 260 ? "line-clamp-3 text-base" : "line-clamp-2 text-sm"} leading-snug font-semibold text-white`}>{current.title}</span>
            <span className="mt-0.5 block truncate text-xs text-ink-soft">{current.artist}</span>
          </button>
          <div aria-hidden className="mt-2 h-0.5 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${time.len ? Math.min(100, (time.at / time.len) * 100) : 0}%` }} />
          </div>
          <div className="mt-auto flex items-center justify-between">
            <button type="button" className="inline-flex size-9 items-center justify-center rounded-full text-white hover:bg-white/10 disabled:opacity-35" onClick={prev} disabled={!hasPrev} aria-label="Previous song">
              <SkipBack aria-hidden size={17} />
            </button>
            <button type="button" className="inline-flex size-11 items-center justify-center rounded-full bg-white text-black transition active:scale-95" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
              <PlayIcon aria-hidden size={19} className={playing ? "" : "ml-0.5"} />
            </button>
            <button type="button" className="inline-flex size-9 items-center justify-center rounded-full text-white hover:bg-white/10" onClick={next} aria-label="Next song">
              <SkipForward aria-hidden size={17} />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-1 pr-8">
            <button type="button" className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" onClick={() => toggleLike(current)} aria-pressed={liked} aria-label={liked ? "Remove from Liked songs" : "Add to Liked songs"}>
              <Heart aria-hidden size={16} className={liked ? "fill-white text-white" : ""} />
            </button>
            <button type="button" className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-white/10 hover:text-white" onClick={() => setView("small")} aria-label="Open the full player" title="Open">
              <Maximize2 aria-hidden size={15} />
            </button>
          </div>
        </div>
      )}
      {view === "big" && !mini && queue.length > 0 && (
        <div className="mt-1 border-t border-white/10 pt-2">
          <p className="px-2 pb-1 text-xs font-medium tracking-wide text-ink-soft uppercase">Up next</p>
          <ul className="max-h-56 overflow-y-auto">
            {queue.map((s, i) => (
              <li key={s.id}>
                <button type="button" onClick={() => playSong(s, queue)} className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-white/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.thumb} alt="" loading="lazy" className="h-9 w-12 shrink-0 rounded object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-white">{s.title}</span>
                    <span className="block truncate text-xs text-ink-soft">{s.artist}</span>
                  </span>
                  <span className="text-xs text-ink-soft tabular-nums">{s.duration ?? i + 1}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Three little bouncing bars, like a "now playing" light. */
export function Equalizer() {
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-[3px]">
      {[0, 0.2, 0.4].map((d) => (
        <span key={d} className="w-[3px] origin-bottom animate-[eq_0.9s_ease-in-out_infinite] rounded-full bg-gradient-to-t from-violet-400 to-blue-300" style={{ height: "100%", animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}

/** 75 -> "1:15". */
function clock(secs: number) {
  const s = Math.max(0, Math.floor(secs || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
