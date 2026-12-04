"use client";
/**
 * The Spotify player. It floats at the side of every page (bottom right on a
 * computer, bottom of the screen on a phone) and can be made bigger, smaller,
 * or minimized into a small black pill at the top, like a phone's "island".
 *
 * It's one element that changes shape, so the Spotify player inside is never
 * reloaded and the music keeps playing in every view and on every page.
 */
import { ChevronDown, ChevronUp, ExternalLink, Minimize2, Music, X } from "lucide-react";
import { useMusic } from "@/lib/client/music";
import { SPOTIFY_TYPE_LABEL, spotifyEmbedUrl, spotifyOpenUrl } from "@/lib/shared/spotify";

const PLAYER_HEIGHT = { small: 152, big: 352 } as const;

export function MusicDock() {
  const { current, view, setView, stop } = useMusic();
  if (!current) return null;
  const island = view === "island";
  const height = PLAYER_HEIGHT[view === "big" ? "big" : "small"];
  const title = current.title ?? SPOTIFY_TYPE_LABEL[current.type];

  return (
    <>
      {/* On phones the panel sits at the bottom, so leave room for it there. */}
      {!island && <div aria-hidden className="sm:hidden" style={{ height: height + 64 }} />}

      <section
        aria-label={`Music player: ${title}`}
        className={`fixed z-40 overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          island
            ? "top-[4.5rem] left-1/2 h-10 w-[min(17rem,calc(100vw-2rem))] -translate-x-1/2 rounded-full bg-black shadow-[0_8px_30px_rgb(0_0_0/0.6)] ring-1 ring-white/10"
            : `right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 rounded-[1.4rem] border border-white/10 bg-[#0d0820]/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl sm:left-auto ${
                view === "big" ? "sm:w-[26rem]" : "sm:w-[22rem]"
              }`
        }`}
      >
        {/* Island: tap to open the full player again */}
        {island && (
          <button
            type="button"
            onClick={() => setView("small")}
            className="flex h-full w-full items-center gap-2.5 pr-4 pl-1.5 text-left"
            aria-label={`Open music player. Playing ${title}`}
          >
            {current.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.thumb} alt="" className="size-7 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600">
                <Music aria-hidden size={14} className="text-white" />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-white">{title}</span>
            <Equalizer />
          </button>
        )}

        {/* Panel controls */}
        <div className={`flex items-center gap-1 px-1 pb-1.5 text-xs text-ink-soft ${island ? "hidden" : ""}`}>
          <span className="min-w-0 flex-1 truncate">
            <span className="text-white">{title}</span>
          </span>
          <a
            href={spotifyOpenUrl(current)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex size-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            aria-label="Open in Spotify"
            title="Open in Spotify"
          >
            <ExternalLink aria-hidden size={15} />
          </a>
          <button
            type="button"
            onClick={() => setView(view === "big" ? "small" : "big")}
            className="inline-flex size-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            aria-label={view === "big" ? "Make player smaller" : "Make player bigger"}
            title={view === "big" ? "Smaller" : "Bigger"}
          >
            {view === "big" ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
          </button>
          <button
            type="button"
            onClick={() => setView("island")}
            className="inline-flex size-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            aria-label="Minimize player"
            title="Minimize"
          >
            <Minimize2 aria-hidden size={15} />
          </button>
          <button
            type="button"
            onClick={stop}
            className="inline-flex size-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            aria-label="Close player"
            title="Close"
          >
            <X aria-hidden size={16} />
          </button>
        </div>

        {/* The Spotify player stays mounted (just hidden) while minimized, so the music never stops. */}
        <div
          className={`overflow-hidden rounded-xl bg-[#0d0820] transition-[height] duration-500 ${island ? "pointer-events-none absolute h-0 w-px opacity-0" : ""}`}
          style={island ? undefined : { height }}
          aria-hidden={island || undefined}
        >
          <iframe
            key={`${current.type}:${current.id}`}
            title={`Spotify player: ${title}`}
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
      </section>
    </>
  );
}

/** Three little bouncing bars, like a "now playing" light. */
function Equalizer() {
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-[3px]">
      {[0, 0.2, 0.4].map((d) => (
        <span key={d} className="w-[3px] origin-bottom animate-[eq_0.9s_ease-in-out_infinite] rounded-full bg-gradient-to-t from-violet-400 to-blue-300" style={{ height: "100%", animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}
