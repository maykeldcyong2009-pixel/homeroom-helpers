"use client";
/** The /music page: paste a Spotify link to play it, and pick from recent ones. */
import { Music, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { useMusic } from "@/lib/client/music";
import { parseSpotifyLink, SPOTIFY_TYPE_LABEL, spotifyKey } from "@/lib/shared/spotify";

export function MusicView() {
  const { current, recent, play, forget } = useMusic();
  const [text, setText] = useState("");
  const [error, setError] = useState("");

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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center gap-3">
        <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white">
          <Music size={24} strokeWidth={1.75} />
        </span>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Music</h1>
          <p className="text-sm text-ink-soft">Study with your own songs and playlists from Spotify.</p>
        </div>
      </div>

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
          <button className="btn btn-pencil min-h-12 px-6" disabled={!text.trim()}>
            <Play aria-hidden size={16} /> Play
          </button>
        </div>
        <p id="spotify-help" className={`text-sm ${error ? "text-apple-dark" : "text-ink-soft"}`} role={error ? "alert" : undefined}>
          {error || "Songs, albums, playlists, artists and podcasts all work. In Spotify: Share → Copy link."}
        </p>
      </form>

      {current && (
        <p className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-100">
          Playing in the player at the side. Make it bigger or smaller, or minimize it into the little pill at the top. It keeps going while you study, play games or switch pages.
        </p>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="recent-title" className="flex flex-col gap-2">
          <h2 id="recent-title" className="text-lg font-semibold text-white">Recently played</h2>
          <ul className="flex flex-col gap-2">
            {recent.map((r) => {
              const key = spotifyKey(r);
              const playing = current && spotifyKey(current) === key;
              return (
                <li key={key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-panel/60 p-2 pl-4">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-white">{r.title ?? SPOTIFY_TYPE_LABEL[r.type]}</span>
                    <span className="text-xs text-ink-soft">{SPOTIFY_TYPE_LABEL[r.type]}{playing ? " · playing now" : ""}</span>
                  </span>
                  <button className="btn btn-chalk min-h-10 px-3" onClick={() => play(r)} aria-label={`Play ${r.title ?? SPOTIFY_TYPE_LABEL[r.type]}`}>
                    <Play aria-hidden size={16} />
                  </button>
                  <button className="btn btn-ghost min-h-10 px-3" onClick={() => forget(key)} aria-label={`Remove ${r.title ?? SPOTIFY_TYPE_LABEL[r.type]} from the list`}>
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
    </div>
  );
}
