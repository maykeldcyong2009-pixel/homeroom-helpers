/**
 * Songs for the Music tab. Browsing uses YouTube's music videos (full songs,
 * played in YouTube's own player). Spotify links still work through Spotify's
 * own player.
 */

/** One song in a list (home, search, artist, liked, queue). */
export interface Song {
  id: string; // YouTube video id
  title: string; // the song name, cleaned up
  artist: string;
  channelId: string;
  thumb: string;
  duration?: string;
}

/** "TaylorSwiftVEVO" -> "Taylor Swift", "Adele - Topic" -> "Adele". */
export function cleanArtist(channel: string): string {
  let c = channel.replace(/\s*-\s*Topic$/i, "").replace(/\s*(official)?\s*(music|channel)?\s*$/i, "").trim();
  if (/VEVO$/i.test(c)) c = c.replace(/VEVO$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return c || channel;
}

const JUNK = /\s*[([][^)\]]*\b(official|lyrics?|audio|video|visuali[sz]er|hd|4k|hq|remaster(ed)?|mv|m\/v|explicit|clean)\b[^)\]]*[)\]]/gi;

/** "Artist - Song (Official Video)" -> { artist, song }. Falls back to the channel as the artist. */
export function parseSongTitle(title: string, channel: string): { artist: string; song: string } {
  const t = title.replace(JUNK, "").replace(/\s+[|｜].*$/, "").replace(/\s{2,}/g, " ").trim();
  const strip = (s: string) => s.replace(/^["“”']+|["“”']+$/g, "").trim();
  const m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (m) return { artist: strip(m[1]), song: strip(m[2]) };
  return { artist: cleanArtist(channel), song: strip(t) || title };
}

/** "3:45" -> 225 seconds (undefined if unknown). */
export function durationSeconds(d: string | undefined): number | undefined {
  if (!d) return undefined;
  return d.split(":").reduce((a, x) => a * 60 + Number(x), 0);
}

/** Genre chips on the Music home page. "" = For you. */
export const MUSIC_GENRES: Array<{ id: string; label: string; query?: string }> = [
  { id: "", label: "For you" },
  { id: "top", label: "Top songs" },
  { id: "pop", label: "Pop", query: "pop hits official music video" },
  { id: "hiphop", label: "Hip-hop", query: "hip hop hits official audio" },
  { id: "rnb", label: "R&B", query: "r&b hits official audio" },
  { id: "latin", label: "Latin", query: "latin hits official video" },
  { id: "rock", label: "Rock", query: "rock hits official video" },
  { id: "country", label: "Country", query: "country hits official audio" },
  { id: "kpop", label: "K-pop", query: "kpop official mv" },
  { id: "lofi", label: "Lofi", query: "lofi hip hop beats to study" },
  { id: "focus", label: "Focus", query: "focus music for studying" },
  { id: "classical", label: "Classical", query: "classical music for studying" },
  { id: "jazz", label: "Jazz", query: "jazz music for studying" },
  { id: "piano", label: "Piano", query: "relaxing piano music" },
];
