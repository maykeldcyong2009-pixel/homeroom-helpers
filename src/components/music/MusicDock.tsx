"use client";
/**
 * The Spotify player, docked at the bottom of every page while something is
 * loaded. It's rendered once in the root layout, so it keeps playing when you
 * switch pages.
 */
import { ChevronDown, ChevronUp, ExternalLink, X } from "lucide-react";
import { useMusic } from "@/lib/client/music";
import { SPOTIFY_TYPE_LABEL, spotifyEmbedUrl, spotifyOpenUrl } from "@/lib/shared/spotify";

export function MusicDock() {
  const { current, expanded, setExpanded, stop } = useMusic();
  if (!current) return null;
  const height = expanded ? 352 : 80;
  return (
    <>
      {/* Spacer so the dock never covers the end of the page. */}
      <div aria-hidden style={{ height: height + 56 }} />
      <section
        aria-label="Music player"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-paper/85 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs text-ink-soft">
            <span className="min-w-0 flex-1 truncate">
              <span className="text-white">{current.title ?? "Now playing"}</span> · {SPOTIFY_TYPE_LABEL[current.type]}
            </span>
            <a href={spotifyOpenUrl(current)} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 hover:bg-white/10 hover:text-white">
              <ExternalLink aria-hidden size={14} /> <span className="hidden sm:inline">Open in Spotify</span>
            </a>
            <button
              type="button"
              onClick={() => setExpanded(!expanded)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 hover:bg-white/10 hover:text-white"
              aria-expanded={expanded}
            >
              {expanded ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
              {expanded ? "Smaller" : "Bigger"}
            </button>
            <button type="button" onClick={stop} className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white" aria-label="Close player">
              <X aria-hidden size={16} />
            </button>
          </div>
          <iframe
            key={`${current.type}:${current.id}`}
            title={`Spotify player: ${current.title ?? SPOTIFY_TYPE_LABEL[current.type]}`}
            src={spotifyEmbedUrl(current)}
            width="100%"
            height={height}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="rounded-xl border-0"
          />
        </div>
      </section>
    </>
  );
}
