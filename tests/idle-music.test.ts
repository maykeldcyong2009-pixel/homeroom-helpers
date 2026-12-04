import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bizCost, bulkCost, cafeDemand, cafeMaxCups, cafeNew, cafePlayDay, CUP_COST, formatNum, TYCOON_START, tycoonBuy, tycoonHire, tycoonIncome, tycoonMaxBuy,
  tycoonStart, tycoonTick,
} from "../src/lib/games/idle";
import { parseSpotifyLink, spotifyEmbedUrl } from "../src/lib/shared/spotify";

const fixed = (v: number) => () => v;

test("formatNum and bulkCost", () => {
  assert.equal(formatNum(999), "999");
  assert.equal(formatNum(1234), "1.23K");
  assert.equal(formatNum(5.6e9), "5.60B");
  assert.equal(formatNum(2.5), "2.5");
  assert.equal(bulkCost(10, 1.1, 0, 1), 10);
  assert.equal(bulkCost(10, 1.1, 0, 2), 21);
  assert.equal(bulkCost(10, 1, 3, 4), 40);
});

test("galaxy tycoon: jobs pay when done, managers keep them going", () => {
  let s = tycoonTick(TYCOON_START, 5);
  assert.equal(s.cash, 0, "nothing runs until started");
  s = tycoonStart(s, "cart");
  s = tycoonTick(s, 0.6);
  assert.equal(s.cash, 0);
  s = tycoonTick(s, 0.7);
  assert.equal(s.cash, 1);
  assert.equal(s.biz.cart!.running, false, "stops after one job");
  s = { ...s, cash: 100 };
  const bought = tycoonBuy(s, "cart", 2)!;
  assert.equal(bought.biz.cart!.owned, 3);
  assert.equal(bought.cash, 100 - bizCost("cart", 1, 2));
  assert.ok(tycoonMaxBuy(s, "cart") >= 10);
  assert.equal(tycoonHire(s, "cart"), null, "manager too expensive");
  let m = tycoonHire({ ...s, cash: 1000 }, "cart")!;
  assert.equal(m.biz.cart!.manager, true);
  m = tycoonTick(m, 12);
  assert.equal(m.cash, 100 + 10, "10 jobs in 12 s, paid automatically");
  assert.ok(tycoonIncome(m) > 0.8 && tycoonIncome(m) < 0.9);
});

test("comet café: demand, buying limits and a played day", () => {
  assert.ok(cafeDemand("sunny", 1, 0, 1) > cafeDemand("sunny", 3, 0, 1));
  assert.ok(cafeDemand("heatwave", 1.5, 0, 1) > cafeDemand("rainy", 1.5, 0, 1));
  assert.ok(cafeDemand("sunny", 1.5, 4, 1) > cafeDemand("sunny", 1.5, 0, 1));
  assert.equal(cafeDemand("rainy", 10, 0, 1), 0);
  assert.equal(cafeMaxCups(20, 0), Math.floor(20 / CUP_COST));
  assert.equal(cafeMaxCups(20, 10), 0);

  const start = { ...cafeNew(fixed(0.1)), forecast: "sunny" as const };
  const next = cafePlayDay(start, { cups: 500, price: 1.5, signs: 1 }, fixed(0.5));
  const d = next.history[0];
  assert.equal(d.weather, "sunny");
  assert.equal(d.cups, cafeMaxCups(20, 1), "can't buy more than cash allows");
  assert.equal(d.sold, Math.min(d.demand, d.cups));
  assert.equal(next.day, 2);
  assert.ok(Math.abs(next.cash - (20 + d.revenue - d.costs)) < 0.011);
});

test("spotify links", () => {
  const id = "4uLU6hMCjMI75M1A2tKUQC";
  for (const s of [
    `https://open.spotify.com/track/${id}`,
    `https://open.spotify.com/track/${id}?si=abc123`,
    `https://open.spotify.com/intl-es/track/${id}`,
    `open.spotify.com/embed/track/${id}`,
    `spotify:track:${id}`,
  ]) assert.deepEqual(parseSpotifyLink(s), { type: "track", id }, s);
  assert.deepEqual(parseSpotifyLink(`https://open.spotify.com/playlist/${id}`), { type: "playlist", id });
  assert.equal(parseSpotifyLink("https://evil.example.com/track/" + id), null);
  assert.equal(parseSpotifyLink(`https://open.spotify.com/user/${id}`), null);
  assert.equal(parseSpotifyLink("https://open.spotify.com/track/short"), null);
  assert.equal(parseSpotifyLink("hello"), null);
  assert.equal(spotifyEmbedUrl({ type: "album", id }), `https://open.spotify.com/embed/album/${id}?utm_source=generator&theme=0`);
});

import { compactCount, formatDuration, parseYouTubeLink, timeAgo, youTubeEmbedUrl } from "../src/lib/shared/youtube";

test("youtube links", () => {
  const id = "dQw4w9WgXcQ";
  for (const s of [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&list=PL123456789012`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/shorts/${id}`,
    `https://m.youtube.com/watch?v=${id}`,
    `youtube.com/embed/${id}`,
    id,
  ]) assert.deepEqual(parseYouTubeLink(s), { kind: "video", id }, s);
  assert.deepEqual(parseYouTubeLink(`https://youtu.be/${id}?t=90`), { kind: "video", id, start: 90 });
  assert.deepEqual(parseYouTubeLink(`https://www.youtube.com/watch?v=${id}&t=1m30s`), { kind: "video", id, start: 90 });
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/playlist?list=PLabcdefghij123"), { kind: "playlist", list: "PLabcdefghij123" });
  assert.equal(parseYouTubeLink(`https://evil.example.com/watch?v=${id}`), null);
  assert.equal(parseYouTubeLink("https://www.youtube.com/@somechannel"), null);
  assert.equal(parseYouTubeLink("algebra help"), null);
  assert.ok(youTubeEmbedUrl({ kind: "video", id, start: 5 }).startsWith(`https://www.youtube-nocookie.com/embed/${id}?`));
  assert.ok(youTubeEmbedUrl({ kind: "video", id, start: 5 }).endsWith("&start=5"));
});

test("video list helpers", () => {
  assert.equal(formatDuration("PT4M5S"), "4:05");
  assert.equal(formatDuration("PT1H2M3S"), "1:02:03");
  assert.equal(formatDuration("PT45S"), "0:45");
  assert.equal(formatDuration("P1DT1M"), "24:01:00");
  assert.equal(formatDuration("P0D"), undefined);
  assert.equal(formatDuration(undefined), undefined);
  assert.equal(compactCount(999), "999");
  assert.equal(compactCount(1234), "1.2K");
  assert.equal(compactCount(15_600), "15K");
  assert.equal(compactCount(2_345_678), "2.3M");
  assert.equal(compactCount(1_200_000_000), "1.2B");
  assert.equal(compactCount(undefined), "");
  const now = Date.parse("2026-12-04T12:00:00Z");
  assert.equal(timeAgo("2026-12-04T11:59:30Z", now), "just now");
  assert.equal(timeAgo("2026-12-04T11:00:00Z", now), "1 hour ago");
  assert.equal(timeAgo("2026-12-01T12:00:00Z", now), "3 days ago");
  assert.equal(timeAgo("2024-11-01T12:00:00Z", now), "2 years ago");
});

import { artistsIn, cleanArtist, durationSeconds, NOT_A_SONG, parseSongTitle } from "../src/lib/shared/music";

test("song titles and artists", () => {
  assert.equal(cleanArtist("TaylorSwiftVEVO"), "Taylor Swift");
  assert.equal(cleanArtist("Adele - Topic"), "Adele");
  assert.equal(cleanArtist("Bad Bunny"), "Bad Bunny");
  assert.deepEqual(parseSongTitle("Bad Bunny - Caro (Official Video)", "Bad Bunny"), { artist: "Bad Bunny", song: "Caro" });
  assert.deepEqual(parseSongTitle("The Weeknd - Blinding Lights (Official Audio)", "TheWeekndVEVO"), { artist: "The Weeknd", song: "Blinding Lights" });
  assert.deepEqual(parseSongTitle("Drake - God's Plan (feat. X) [Lyrics] | Rap", "Lyrics Hub"), { artist: "Drake", song: "God's Plan (feat. X)" });
  assert.deepEqual(parseSongTitle("Flowers", "Miley Cyrus - Topic"), { artist: "Miley Cyrus", song: "Flowers" });
  assert.deepEqual(parseSongTitle('"Anti-Hero" Official Music Video', "TaylorSwiftVEVO").artist, "Taylor Swift");
  // Real titles from the music chart
  assert.deepEqual(parseSongTitle("Anuel AA ft Cosculluela, Chris Jedi | LOS DIABLOS ( Visualizer ) | R.H.L.M 2", "Anuel AA"), { artist: "Anuel AA, Cosculluela, Chris Jedi", song: "LOS DIABLOS" });
  assert.deepEqual(parseSongTitle("Anuel AA ft Ovy On The Drums - NEBLINA ( Visualizer ) | R.H.L.M 2", "Anuel AA"), { artist: "Anuel AA, Ovy On The Drums", song: "NEBLINA" });
  assert.deepEqual(parseSongTitle("Anuel AA | SE TOCO (Video Oficial)", "Anuel AA"), { artist: "Anuel AA", song: "SE TOCO" });
  assert.deepEqual(parseSongTitle("YFN Lucci - part III. [Official Music Video]", "YFN Lucci"), { artist: "YFN Lucci", song: "part III." });
  assert.deepEqual(parseSongTitle("Love is Blind (Feat. Jung Kook of BTS)", "CODE KUNST - Topic"), { artist: "CODE KUNST", song: "Love is Blind (Feat. Jung Kook of BTS)" });
  assert.deepEqual(artistsIn({ artist: "Bad Bunny, Jhay Cortez & Tainy", title: "DÁKITI (feat. Mora)" }), ["Bad Bunny", "Jhay Cortez", "Tainy", "Mora"]);
  assert.deepEqual(artistsIn({ artist: "Daddy Yankee x Bad Bunny", title: "X" }), ["Daddy Yankee", "Bad Bunny"]);
  assert.ok(NOT_A_SONG.test("Bad Bunny’s Top 10 Most Streamed Songs"));
  assert.ok(NOT_A_SONG.test("GASOLINA x EoO Mashup by Mpop_"));
  assert.ok(NOT_A_SONG.test("making a BAD BUNNY beat"));
  assert.ok(!NOT_A_SONG.test("Bad Bunny - Tití Me Preguntó (Video Oficial)"));
  assert.equal(durationSeconds("3:45"), 225);
  assert.equal(durationSeconds("1:02:03"), 3723);
  assert.equal(durationSeconds(undefined), undefined);
});

test("audio-only songs: automatic uploads and Official Audio, never music videos", async () => {
  const { isAudioOnly, parseArtTrack } = await import("../src/lib/shared/music");
  const desc = "Provided to YouTube by Republic Records\n\nThe Fate of Ophelia · Taylor Swift\n\nThe Life of a Showgirl\n\n℗ 2025 Taylor Swift\n\nReleased on: 2025-10-03\n\nAuto-generated by YouTube.";
  assert.deepEqual(parseArtTrack(desc, "The Fate of Ophelia", "Taylor Swift - Topic"), { song: "The Fate of Ophelia", artists: ["Taylor Swift"] });
  assert.deepEqual(parseArtTrack("Provided to YouTube by X\n\nGolden · HUNTR/X · EJAE · AUDREY NUNA\n\nAuto-generated by YouTube.", "Golden", "HUNTR/X - Topic")?.artists, ["HUNTR/X", "EJAE", "AUDREY NUNA"]);
  assert.equal(parseArtTrack("Watch the new video!", "Song", "Artist"), null);
  assert.deepEqual(parseArtTrack("Provided to YouTube by Rimas\n\nDtMF · Bad Bunny · Benito A. Martinez Ocasio · Roberto José Rosado Torres\n\nAuto-generated by YouTube.", "DtMF", "Bad Bunny - Topic")?.artists, ["Bad Bunny"]);
  assert.deepEqual(parseArtTrack("Provided to YouTube by Island\n\nSeñorita · Shawn Mendes · Camila Cabello\n\nAuto-generated by YouTube.", "Señorita", "Shawn Mendes - Topic")?.artists, ["Shawn Mendes", "Camila Cabello"]);
  assert.equal(isAudioOnly({ title: "The Fate of Ophelia", channel: "Taylor Swift - Topic", description: desc }), true);
  assert.equal(isAudioOnly({ title: "Song (Official Audio)", channel: "ArtistVEVO", description: "" }), true);
  assert.equal(isAudioOnly({ title: "Song (Official Music Video)", channel: "ArtistVEVO", description: "Stream now" }), false);
  assert.equal(isAudioOnly({ title: "Song (Official Lyric Video)", channel: "Artist", description: "" }), false);
  assert.equal(isAudioOnly({ title: "Song (Audio Visualizer)", channel: "Artist", description: "" }), false);
  assert.equal(isAudioOnly({ title: "Neton Vega, Fuerza Regida - Olimpo (Video Oficial)", channel: "Neton Vega - Topic", description: "Provided to YouTube by X\n\nOlimpo · Neton Vega\n\nAuto-generated by YouTube." }), false);
  assert.equal(isAudioOnly({ title: "Video Games", channel: "Lana Del Rey - Topic", description: "Provided to YouTube by X\n\nVideo Games · Lana Del Rey\n\nAuto-generated by YouTube." }), true);
});
