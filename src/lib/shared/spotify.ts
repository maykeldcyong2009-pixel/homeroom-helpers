/**
 * Spotify links for the Music tab. We only ever show Spotify's own embedded
 * player (open.spotify.com/embed/...), so playback follows Spotify's rules:
 * full songs for people logged in to Spotify in that browser, 30-second
 * previews otherwise.
 */
export const SPOTIFY_TYPES = ["track", "album", "playlist", "artist", "episode", "show"] as const;
export type SpotifyType = (typeof SPOTIFY_TYPES)[number];

export interface SpotifyLink {
  type: SpotifyType;
  id: string;
}

const ID = /^[A-Za-z0-9]{22}$/;

/**
 * Accepts https://open.spotify.com/track/ID (with or without "intl-xx/",
 * "?si=..." or "embed/"), and spotify:track:ID URIs. Returns null otherwise.
 */
export function parseSpotifyLink(input: string): SpotifyLink | null {
  const text = input.trim();
  const uri = text.match(/^spotify:([a-z]+):([A-Za-z0-9]+)$/);
  if (uri) return check(uri[1], uri[2]);

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.hostname !== "open.spotify.com") return null;
  const parts = url.pathname.split("/").filter(Boolean).filter((p) => !/^intl-[a-z-]+$/i.test(p) && p !== "embed");
  if (parts.length < 2) return null;
  return check(parts[0], parts[1]);
}

function check(type: string, id: string): SpotifyLink | null {
  if (!(SPOTIFY_TYPES as readonly string[]).includes(type) || !ID.test(id)) return null;
  return { type: type as SpotifyType, id };
}

export const spotifyEmbedUrl = (l: SpotifyLink) => `https://open.spotify.com/embed/${l.type}/${l.id}?utm_source=generator&theme=0`;
export const spotifyOpenUrl = (l: SpotifyLink) => `https://open.spotify.com/${l.type}/${l.id}`;
export const spotifyKey = (l: SpotifyLink) => `${l.type}:${l.id}`;

export const SPOTIFY_TYPE_LABEL: Record<SpotifyType, string> = {
  track: "Song",
  album: "Album",
  playlist: "Playlist",
  artist: "Artist",
  episode: "Episode",
  show: "Podcast",
};
