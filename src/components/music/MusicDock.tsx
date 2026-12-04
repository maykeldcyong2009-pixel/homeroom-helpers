"use client";
/**
 * The music player. It floats at the bottom right of every page; grab its top
 * bar to move it anywhere (double-click the bar to send it back). It can be
 * made bigger or smaller, or minimized into a small black pill at the top,
 * like a phone's "island".
 *
 * It's one element that changes shape, so the player inside is never reloaded
 * and the music keeps going on every page. Spotify links use Spotify's player;
 * songs from the Music tab use YouTube's player, which must stay visible, so a
 * song pauses while the player is minimized and picks up again when opened.
 */
import {
  ChevronDown, ChevronUp, ExternalLink, GripHorizontal, Heart, Minimize2, Music, Pause, SkipBack, SkipForward, X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { isSong, type MusicItem, RESUME_VOLUME, useMusic } from "@/lib/client/music";
import { useStoredState } from "@/lib/client/store";
import { SPOTIFY_TYPE_LABEL, spotifyEmbedUrl, spotifyOpenUrl } from "@/lib/shared/spotify";

const SPOTIFY_HEIGHT = { small: 152, big: 352 } as const;
type Pos = { x: number; y: number } | null;
const NO_POS: Pos = null;
const EDGE = 8;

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
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);

  // Keep a moved player on screen when the window or the player changes size.
  useEffect(() => {
    const el = box.current;
    if (!el || !pos || view === "island") return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const c = clampPos(pos, r.width, r.height);
      if (c.x !== pos.x || c.y !== pos.y) setPos(c);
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
  };

  if (!current) return null;
  const island = view === "island";
  const song = isSong(current);
  const title = current.title ?? (isSong(current) ? "Song" : SPOTIFY_TYPE_LABEL[current.type]);
  const moved = !!pos && !island;

  const place = island
    ? "top-[4.5rem] left-1/2 h-10 w-[min(17rem,calc(100vw-2rem))] -translate-x-1/2 rounded-full bg-black shadow-[0_8px_30px_rgb(0_0_0/0.6)] ring-1 ring-white/10"
    : `${moved ? "" : "right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))]"} w-[calc(100vw-1.5rem)] rounded-[1.4rem] border border-white/10 bg-[#0a0a0a]/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl ${
        view === "big" ? (song ? "sm:w-[28rem]" : "sm:w-[26rem]") : song ? "sm:w-[24rem]" : "sm:w-[22rem]"
      } ${dragging ? "cursor-grabbing select-none shadow-[0_20px_60px_rgb(0_0_0/0.7)] ring-2 ring-blue-400/40" : ""}`;

  return (
    <>
      {/* On phones the panel sits at the bottom, so leave room for it there. */}
      {!island && !moved && <div aria-hidden className="sm:hidden" style={{ height: (song ? 300 : SPOTIFY_HEIGHT[view === "big" ? "big" : "small"] + 64) }} />}

      <section
        ref={box}
        aria-label={`Music player: ${title}`}
        className={`fixed z-40 overflow-hidden ${dragging ? "" : "transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"} ${place}`}
        style={moved ? { left: pos.x, top: pos.y } : undefined}
      >
        {island && <Island item={current} onOpen={() => setView("small")} />}

        {/* Top bar: grab here to move the player */}
        <div
          className={`flex touch-none items-center gap-1 px-1 pb-1.5 text-xs text-ink-soft ${island ? "hidden" : ""} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={() => setPos(null)}
          title="Drag to move. Double-click to put it back."
        >
          <GripHorizontal aria-hidden size={14} className="shrink-0 opacity-60" />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-white">{title}</span>
            {isSong(current) && <span> · {current.artist}</span>}
          </span>
          <a
            href={isSong(current) ? `https://www.youtube.com/watch?v=${current.id}` : spotifyOpenUrl(current)}
            target="_blank"
            rel="noreferrer"
            className={iconBtn}
            aria-label={song ? "Open on YouTube" : "Open in Spotify"}
            title={song ? "Open on YouTube" : "Open in Spotify"}
          >
            <ExternalLink aria-hidden size={15} />
          </a>
          <button type="button" onClick={() => setView(view === "big" ? "small" : "big")} className={iconBtn} aria-label={view === "big" ? "Make player smaller" : "Make player bigger"} title={view === "big" ? "Smaller" : "Bigger"}>
            {view === "big" ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
          </button>
          <button type="button" onClick={() => setView("island")} className={iconBtn} aria-label="Minimize player" title="Minimize">
            <Minimize2 aria-hidden size={15} />
          </button>
          <button type="button" onClick={stop} className={iconBtn} aria-label="Close player" title="Close">
            <X aria-hidden size={16} />
          </button>
        </div>

        {isSong(current) ? <SongPlayer key={current.id} island={island} /> : <SpotifyPlayer island={island} />}
      </section>
    </>
  );
}

function Island({ item, onOpen }: { item: MusicItem; onOpen: () => void }) {
  const song = isSong(item);
  const title = item.title ?? (isSong(item) ? "Song" : SPOTIFY_TYPE_LABEL[item.type]);
  return (
    <button type="button" onClick={onOpen} className="flex h-full w-full items-center gap-2.5 pr-4 pl-1.5 text-left" aria-label={`Open music player. ${song ? "Paused" : "Playing"}: ${title}`}>
      {item.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumb} alt="" className="size-7 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600">
          <Music aria-hidden size={14} className="text-white" />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-white">{title}</span>
      {song ? <Pause aria-hidden size={14} className="shrink-0 text-ink-soft" /> : <Equalizer />}
    </button>
  );
}

function SpotifyPlayer({ island }: { island: boolean }) {
  const { current, view } = useMusic();
  if (!current || isSong(current)) return null;
  const height = SPOTIFY_HEIGHT[view === "big" ? "big" : "small"];
  return (
    // The Spotify player stays mounted (just hidden) while minimized, so the music never stops.
    <div
      className={`overflow-hidden rounded-xl bg-[#0a0a0a] transition-[height] duration-500 ${island ? "pointer-events-none absolute h-0 w-px opacity-0" : ""}`}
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
function SongPlayer({ island }: { island: boolean }) {
  const { current, view, queue, next, prev, hasPrev, playSong, toggleLike, isLiked } = useMusic();
  const frame = useRef<HTMLIFrameElement>(null);
  const pausedByUs = useRef(false);
  const quietDone = useRef(false);
  const quiet = isSong(current) && !!current.quiet;

  const command = useCallback((func: "playVideo" | "pauseVideo" | "setVolume" | "unMute", args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }, []);

  // YouTube's player has to stay visible while it plays, so pause while minimized.
  useEffect(() => {
    if (island) {
      pausedByUs.current = true;
      command("pauseVideo");
    } else if (pausedByUs.current) {
      pausedByUs.current = false;
      command("playVideo");
    }
  }, [island, command]);

  // When a song ends, play the next one.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== frame.current?.contentWindow) return;
      let d: { event?: string; info?: number | { playerState?: number } } = {};
      try {
        d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      // The "welcome back" song starts muted, then turns on at a low volume (no loud blast).
      if (quiet && !quietDone.current && d.event) {
        quietDone.current = true;
        command("setVolume", [RESUME_VOLUME]);
        command("unMute");
      }
      const ended = (d.event === "onStateChange" && d.info === 0) || (d.event === "infoDelivery" && typeof d.info === "object" && d.info?.playerState === 0);
      if (ended) next();
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [next, quiet, command]);

  if (!isSong(current)) return null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const liked = isLiked(current.id);
  const ctl = "inline-flex size-10 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent";

  return (
    <div className={island ? "pointer-events-none absolute h-0 w-px overflow-hidden opacity-0" : ""} aria-hidden={island || undefined}>
      <div className="aspect-video min-h-[200px] w-full overflow-hidden rounded-xl bg-black">
        <iframe
          ref={frame}
          title={`Now playing: ${current.title} by ${current.artist}`}
          src={`https://www.youtube-nocookie.com/embed/${current.id}?autoplay=1${quiet ? "&mute=1" : ""}&enablejsapi=1&playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(origin)}`}
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*")}
          className="size-full"
          style={{ border: 0, display: "block" }}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          tabIndex={island ? -1 : undefined}
        />
      </div>
      <div className="flex items-center gap-1 px-1 pt-1.5">
        <button type="button" className={ctl} onClick={prev} disabled={!hasPrev} aria-label="Previous song">
          <SkipBack aria-hidden size={18} />
        </button>
        <button type="button" className={ctl} onClick={next} aria-label="Next song">
          <SkipForward aria-hidden size={18} />
        </button>
        <span className="min-w-0 flex-1 truncate px-1 text-xs text-ink-soft">{queue[0] ? `Next: ${queue[0].title}` : "Then: more from this artist"}</span>
        <button type="button" className={ctl} onClick={() => toggleLike(current)} aria-pressed={liked} aria-label={liked ? "Remove from Liked songs" : "Add to Liked songs"}>
          <Heart aria-hidden size={18} className={liked ? "fill-white text-white" : ""} />
        </button>
      </div>
      {view === "big" && queue.length > 0 && (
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
