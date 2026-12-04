"use client";
/**
 * Pinpoint: look at a photo of a famous place and drop a pin where you think
 * it is. 5 rounds, up to 5,000 points each (closer = more). Photos and short
 * descriptions come from Wikipedia's public page-summary API, in the browser.
 */
import { ArrowRight, Expand, ExternalLink, Lightbulb, MapPin, Play, RotateCcw, Shrink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { distanceKm, formatKm, MAX_POINTS, ROUNDS, roundPoints, shuffledPlaces, type Mode } from "@/lib/games/geo";
import { REGIONS, type Place } from "@/lib/games/places";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { loadLand, WorldMap } from "./WorldMap";

const GAME = gameById("geo")!;

interface Info {
  image: string;
  lat: number;
  lon: number;
  extract: string;
  url: string;
}

interface Summary {
  extract?: string;
  coordinates?: { lat?: number; lon?: number };
  originalimage?: { source?: string; width?: number };
  thumbnail?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

/** A photo URL that isn't huge: the original when it's small, else a 1280px copy. */
function photoOf(d: Summary): string | null {
  const src = d.originalimage?.source;
  if (!src || /\.svg$/i.test(src)) return null;
  if ((d.originalimage?.width ?? 0) <= 1600) return src;
  const thumb = d.thumbnail?.source;
  return thumb && /\/\d+px-/.test(thumb) ? thumb.replace(/\/\d+px-/, "/1280px-") : src;
}

function preload(src: string): Promise<boolean> {
  return new Promise((done) => {
    const img = new Image();
    const t = setTimeout(() => done(false), 15000);
    img.onload = () => {
      clearTimeout(t);
      done(true);
    };
    img.onerror = () => {
      clearTimeout(t);
      done(false);
    };
    img.src = src;
  });
}

const infoCache = new Map<string, Promise<Info | null>>();
/** The photo and facts for a place (null when Wikipedia has no usable photo). */
function loadInfo(place: Place): Promise<Info | null> {
  let job = infoCache.get(place.wiki);
  if (!job) {
    job = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(place.wiki)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Summary>) : null))
      .then(async (d) => {
        const image = d && photoOf(d);
        if (!d || !image || !(await preload(image))) return null;
        // Use Wikipedia's coordinates when they agree with ours (within 300 km).
        const c = d.coordinates;
        const ok = typeof c?.lat === "number" && typeof c?.lon === "number" && distanceKm([c.lat, c.lon], [place.lat, place.lon]) < 300;
        return {
          image,
          lat: ok ? c!.lat! : place.lat,
          lon: ok ? c!.lon! : place.lon,
          extract: d.extract ?? "",
          url: d.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(place.wiki)}`,
        };
      })
      .catch(() => null);
    infoCache.set(place.wiki, job);
    job.then((v) => !v && infoCache.delete(place.wiki));
  }
  return job;
}

interface Round {
  place: Place;
  info: Info;
  guess?: [number, number];
  km?: number;
  points?: number;
  hint: boolean;
}

type Phase = "ready" | "loading" | "guess" | "result" | "over" | "offline";

const MODES: Array<{ id: Mode; name: string }> = [{ id: "world", name: "Whole world" }, ...REGIONS];

export function Pinpoint() {
  const { best, report } = useBestScores();
  const [mode, setMode] = useState<Mode>("world");
  const [phase, setPhase] = useState<Phase>("ready");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [fitPhoto, setFitPhoto] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const queue = useRef<Place[]>([]);
  const token = useRef(0);

  const round = rounds[rounds.length - 1];
  const total = rounds.reduce((s, r) => s + (r.points ?? 0), 0);
  const bestKey = mode === "world" ? "geo" : `geo:${mode}`;

  useEffect(() => {
    void loadLand();
  }, []);

  /** Takes places off the queue until one has a photo that loads. */
  const nextPlace = useCallback(async (): Promise<Round | null> => {
    for (let tries = 0; tries < 6 && queue.current.length; tries++) {
      const place = queue.current.shift()!;
      const info = await loadInfo(place);
      if (info) {
        // Warm up the next one while this round is played.
        if (queue.current[0]) void loadInfo(queue.current[0]);
        return { place, info, hint: false };
      }
    }
    return null;
  }, []);

  const advance = useCallback(
    async (fresh: boolean) => {
      const my = ++token.current;
      setPhase("loading");
      setPin(null);
      setFitPhoto(false);
      const r = await nextPlace();
      if (my !== token.current) return;
      if (!r) {
        setPhase("offline");
        return;
      }
      setRounds((prev) => (fresh ? [r] : [...prev, r]));
      setPhase("guess");
    },
    [nextPlace],
  );

  const start = (m: Mode = mode) => {
    setMode(m);
    queue.current = shuffledPlaces(m);
    setRounds([]);
    setNewBest(false);
    void advance(true);
  };

  const guess = () => {
    if (!round || !pin || phase !== "guess") return;
    const km = distanceKm(pin, [round.info.lat, round.info.lon]);
    const points = roundPoints(km, round.hint);
    setRounds((prev) => prev.map((r, i) => (i === prev.length - 1 ? { ...r, guess: pin, km, points } : r)));
    setPhase("result");
  };

  const next = () => {
    if (rounds.length >= ROUNDS) {
      setNewBest(report(bestKey, total));
      setPhase("over");
    } else void advance(false);
  };

  const useHint = () => setRounds((prev) => prev.map((r, i) => (i === prev.length - 1 ? { ...r, hint: true } : r)));

  // Space / Enter: guess, then next round.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || (e.target as HTMLElement | null)?.closest("input, textarea, button, [role=application]")) return;
      if (phase === "guess" && pin) {
        e.preventDefault();
        guess();
      } else if (phase === "result") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const hintText = round
    ? mode === "world"
      ? `Somewhere in ${REGIONS.find((r) => r.id === round.place.region)?.name}`
      : `In ${round.place.country}`
    : "";

  const stats = (
    <>
      <Stat label="Round" value={phase === "ready" ? "-" : `${Math.min(rounds.length, ROUNDS)}/${ROUNDS}`} />
      <Stat label="Score" value={total.toLocaleString("en-US")} live />
      <Stat label="Best" value={best[bestKey] !== undefined ? best[bestKey].toLocaleString("en-US") : "-"} />
    </>
  );

  if (phase === "ready" || phase === "over" || phase === "offline") {
    return (
      <GameFrame game={GAME} stats={stats}>
        <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-panel/60 p-4 backdrop-blur-md sm:p-6">
          {phase === "over" && (
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm text-ink-soft">Final score</p>
                <p className="text-3xl font-semibold text-white tabular-nums" role="status">
                  {total.toLocaleString("en-US")} <span className="text-base font-normal text-ink-soft">/ {(ROUNDS * MAX_POINTS).toLocaleString("en-US")}</span>
                </p>
                {newBest && <p className="mt-1 text-sm font-medium text-white">New best score!</p>}
              </div>
              <ol className="flex flex-col divide-y divide-white/10 rounded-xl border border-white/10">
                {rounds.map((r, i) => (
                  <li key={r.place.wiki} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="w-4 text-ink-soft tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-white">
                      {r.place.name} <span className="text-ink-soft">· {r.place.country}</span>
                    </span>
                    <span className="hidden text-ink-soft tabular-nums sm:inline">{formatKm(r.km ?? 0)}</span>
                    <span className="w-14 text-right font-medium text-white tabular-nums">{(r.points ?? 0).toLocaleString("en-US")}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {phase === "offline" && (
            <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-ink-soft" role="alert">
              The photos come from Wikipedia, and they aren&apos;t loading right now. Check your connection and try again.
            </p>
          )}
          {phase === "ready" && (
            <div className="flex flex-col gap-1.5 text-sm text-ink-soft">
              <p className="text-base text-white">Where in the world is this?</p>
              <p>You get a photo of a famous place. Drop a pin on the map where you think it is. The closer you are, the more points you get (up to 5,000 a round).</p>
              <p>Stuck? A hint tells you the area, but halves that round&apos;s points.</p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium tracking-wide text-ink-soft uppercase">Places from</p>
            <div className="flex flex-wrap gap-1.5">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  aria-pressed={mode === m.id}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${mode === m.id ? "border-white bg-white text-black" : "border-white/15 text-ink-soft hover:border-white/40 hover:text-white"}`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => start()} className="btn btn-pencil min-h-11 self-start px-5">
            {phase === "ready" ? <Play aria-hidden size={16} /> : <RotateCcw aria-hidden size={16} />}
            {phase === "ready" ? "Start" : "Play again"}
          </button>
        </div>
      </GameFrame>
    );
  }

  return (
    <GameFrame game={GAME} stats={stats}>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/10 bg-black sm:aspect-[2/1]">
        {round && phase !== "loading" ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Wikipedia photo, already preloaded
          <img
            src={round.info.image}
            alt="A photo of the mystery place"
            draggable={false}
            className={`size-full select-none ${fitPhoto ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <div className="grid size-full place-items-center text-sm text-ink-soft">
            <span className="flex items-center gap-2">
              <MapPin aria-hidden size={16} className="animate-pulse" /> Finding a place…
            </span>
          </div>
        )}
        {round && phase !== "loading" && (
          <button
            type="button"
            onClick={() => setFitPhoto((f) => !f)}
            className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-white backdrop-blur hover:bg-white/15"
            aria-label={fitPhoto ? "Fill the frame" : "Show the whole photo"}
            title={fitPhoto ? "Fill the frame" : "Show the whole photo"}
          >
            {fitPhoto ? <Expand aria-hidden size={15} /> : <Shrink aria-hidden size={15} />}
          </button>
        )}
        {round?.hint && phase === "guess" && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-xs text-white backdrop-blur">
            <Lightbulb aria-hidden size={13} /> {hintText}
          </span>
        )}
      </div>

      <WorldMap
        key={rounds.length}
        pin={phase === "result" ? (round?.guess ?? null) : pin}
        answer={phase === "result" && round ? [round.info.lat, round.info.lon] : null}
        onPick={setPin}
        locked={phase !== "guess"}
      />

      {phase === "result" && round ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-panel/60 p-4 backdrop-blur-md" role="status">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-2xl font-semibold text-white tabular-nums">+{(round.points ?? 0).toLocaleString("en-US")}</p>
            <p className="text-sm text-ink-soft">
              {formatKm(round.km ?? 0)} away{round.hint ? " · hint used" : ""}
            </p>
          </div>
          <div>
            <p className="font-medium text-white">
              {round.place.name} <span className="font-normal text-ink-soft">· {round.place.country}</span>
            </p>
            {round.info.extract && <p className="mt-1 line-clamp-3 text-sm text-ink-soft">{round.info.extract}</p>}
            <a href={round.info.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs text-ink-soft hover:text-white">
              Photo and facts from Wikipedia <ExternalLink aria-hidden size={12} />
            </a>
          </div>
          <button type="button" onClick={next} className="btn btn-pencil min-h-11 self-start px-5">
            {rounds.length >= ROUNDS ? "See your score" : "Next place"} <ArrowRight aria-hidden size={16} />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={guess} disabled={!pin || phase !== "guess"} className="btn btn-pencil min-h-11 flex-1 px-5 disabled:opacity-40 sm:flex-none">
            <MapPin aria-hidden size={16} /> {pin ? "Guess" : "Tap the map to drop a pin"}
          </button>
          <button
            type="button"
            onClick={useHint}
            disabled={phase !== "guess" || !!round?.hint}
            className="btn btn-ghost min-h-11 px-4 disabled:opacity-40"
            title="Shows the area, but halves this round's points"
          >
            <Lightbulb aria-hidden size={16} /> Hint
          </button>
        </div>
      )}
    </GameFrame>
  );
}
