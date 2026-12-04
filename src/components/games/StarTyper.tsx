"use client";
/**
 * Star Typer: a timed typing test (WPM, accuracy, keys to practice) and
 * "Meteor words", where words fall and typing one zaps it.
 */
import { Heart, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { accuracy, compareTyped, wpm } from "@/lib/games/logic";
import { meteorWord, testText } from "@/lib/games/typingText";
import { BoardMessage, GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";

const GAME = gameById("typing")!;
type Mode = "test" | "meteor";

export function StarTyper() {
  const [mode, setMode] = useState<Mode>("test");
  return (
    <GameFrame game={GAME}>
      <div role="tablist" aria-label="Mode" className="flex w-fit gap-1 rounded-xl border border-white/10 bg-panel/60 p-1">
        {([["test", "Speed test"], ["meteor", "Meteor words"]] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            onClick={() => setMode(id)}
            className={`min-h-10 rounded-lg px-4 text-sm font-medium transition ${mode === id ? "bg-chalk text-white" : "text-ink-soft hover:text-white"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "test" ? <SpeedTest /> : <MeteorWords />}
    </GameFrame>
  );
}

// ------------------------------------------------------------ Speed test

function SpeedTest() {
  const { best, report } = useBestScores();
  const [seconds, setSeconds] = useState(30);
  const [text, setText] = useState("");
  const [typed, setTyped] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [keys, setKeys] = useState({ total: 0, wrong: 0 });
  const [missed, setMissed] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ wpm: number; acc: number; newBest: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);

  const reset = useCallback(() => {
    setText(testText());
    setTyped("");
    setStartedAt(null);
    setKeys({ total: 0, wrong: 0 });
    setMissed({});
    setResult(null);
    inputRef.current?.focus();
  }, []);

  // New text on first load (random, so client only) and when the length changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => reset(), [reset, seconds]);

  const left = startedAt === null ? seconds : Math.max(0, seconds - Math.floor((now - startedAt) / 1000));

  useEffect(() => {
    if (startedAt === null || result) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [startedAt, result]);

  useEffect(() => {
    if (startedAt === null || result || left > 0) return;
    const { correct } = compareTyped(text, typed);
    const score = wpm(correct, seconds * 1000);
    const acc = accuracy(keys.total - keys.wrong, keys.total);
    const newBest = score > 0 && report(`typing:${seconds}`, score);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult({ wpm: score, acc, newBest });
  }, [left, startedAt, result, text, typed, seconds, keys, report]);

  // Keep the current line in view.
  useEffect(() => {
    const box = boxRef.current;
    const caret = caretRef.current;
    if (box && caret) box.scrollTop = Math.max(0, caret.offsetTop - box.offsetTop - 40);
  }, [typed]);

  function onType(value: string) {
    if (result) return;
    if (startedAt === null) {
      const t = Date.now();
      setStartedAt(t);
      setNow(t);
    }
    if (value.length > typed.length) {
      const added = value.slice(typed.length);
      let wrong = 0;
      const miss = { ...missed };
      for (let i = 0; i < added.length; i++) {
        const want = text[typed.length + i];
        if (added[i] !== want) {
          wrong++;
          if (want && want !== " ") miss[want] = (miss[want] ?? 0) + 1;
        }
      }
      setKeys((k) => ({ total: k.total + added.length, wrong: k.wrong + wrong }));
      if (wrong) setMissed(miss);
    }
    setTyped(value.slice(0, text.length));
  }

  const live = compareTyped(text, typed);
  const elapsed = startedAt === null ? 0 : Math.min(seconds * 1000, now - startedAt);
  const liveWpm = elapsed > 2000 ? wpm(live.correct, elapsed) : 0;
  const practice = Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 4);

  const chars = useMemo(() => text.split(""), [text]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Stat label="Time" value={`${left}s`} />
        <Stat label="WPM" value={liveWpm} />
        <Stat label="Accuracy" value={`${accuracy(keys.total - keys.wrong, keys.total)}%`} />
        <Stat label={`Best (${seconds}s)`} value={best[`typing:${seconds}`] ?? "–"} />
        <div className="ml-auto flex gap-1" role="group" aria-label="Test length">
          {[30, 60].map((s) => (
            <button
              key={s}
              aria-pressed={seconds === s}
              onClick={() => setSeconds(s)}
              className={`btn min-h-10 px-3 ${seconds === s ? "btn-chalk ring-1 ring-chalk" : "btn-ghost"}`}
            >
              {s}s
            </button>
          ))}
          <button className="btn btn-ghost min-h-10 px-3" onClick={reset} aria-label="New text">
            <RotateCcw aria-hidden size={16} />
          </button>
        </div>
      </div>

      <div className="relative">
        <div
          ref={boxRef}
          onClick={() => inputRef.current?.focus()}
          className="notebook relative h-[9.1rem] overflow-hidden rounded-2xl border p-5 font-mono text-xl leading-[2.2rem] sm:h-[10.3rem] sm:text-2xl sm:leading-[2.6rem]"
        >
          {chars.map((ch, i) => {
            const state = i < typed.length ? (typed[i] === ch ? "ok" : "bad") : i === typed.length ? "caret" : "todo";
            return (
              <span
                key={i}
                ref={state === "caret" ? caretRef : undefined}
                className={
                  state === "ok"
                    ? "text-white"
                    : state === "bad"
                      ? "rounded-sm bg-apple/25 text-apple-dark"
                      : state === "caret"
                        ? "border-l-2 border-chalk text-ink-soft/70"
                        : "text-ink-soft/50"
                }
              >
                {ch}
              </span>
            );
          })}
        </div>
        <input
          ref={inputRef}
          value={typed}
          onChange={(e) => onType(e.target.value)}
          onPaste={(e) => e.preventDefault()}
          aria-label="Type the text shown"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
        />
        {result && (
          <BoardMessage title={`${result.wpm} WPM`}>
            <p className="text-ink-soft">
              {result.acc}% accuracy{result.newBest ? " · New best!" : ""}
            </p>
            {practice.length > 0 && (
              <p className="text-sm text-ink-soft">
                Keys to practice:{" "}
                {practice.map(([k]) => (
                  <kbd key={k} className="mx-0.5 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-white">{k}</kbd>
                ))}
              </p>
            )}
            <button className="btn btn-pencil mt-1" onClick={reset}>
              <RotateCcw aria-hidden size={16} /> Try again
            </button>
          </BoardMessage>
        )}
      </div>
      <p className="text-sm text-ink-soft">
        {startedAt === null && !result ? "Tap the text and start typing. The clock starts with your first key. " : ""}
        Tip: rest your fingers on <kbd className="text-white">A S D F</kbd> and <kbd className="text-white">J K L ;</kbd> and
        look at the screen, not the keys. Accuracy first, then speed.
      </p>
    </>
  );
}

// ------------------------------------------------------------ Meteor words

interface Meteor {
  id: number;
  word: string;
  x: number; // percent from the left
  y: number; // 0..1 from the top
  speed: number; // fraction of the height per second
}

const LIVES = 3;

function MeteorWords() {
  const { best, report } = useBestScores();
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState<{ score: number; newBest: boolean } | null>(null);
  const [meteors, setMeteors] = useState<Meteor[]>([]);
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [zapped, setZapped] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const meteorsRef = useRef<Meteor[]>([]);
  const level = Math.floor(zapped / 8);

  const updateMeteors = useCallback((next: Meteor[]) => {
    meteorsRef.current = next;
    setMeteors(next);
  }, []);

  const start = () => {
    updateMeteors([]);
    setScore(0);
    setZapped(0);
    setLives(LIVES);
    setInput("");
    setOver(null);
    setRunning(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  // Animation loop: move meteors, count the ones that land.
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const moved = meteorsRef.current.map((m) => ({ ...m, y: m.y + m.speed * dt }));
      const next = moved.filter((m) => m.y < 1);
      const landed = moved.length - next.length;
      updateMeteors(next);
      if (landed) setLives((l) => Math.max(0, l - landed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, updateMeteors]);

  // Spawn new meteors, faster as the level climbs.
  useEffect(() => {
    if (!running) return;
    const spawn = () => {
      const ms = meteorsRef.current;
      if (ms.length >= 6) return;
      const m = { id: nextId.current++, word: meteorWord(level), x: 6 + Math.random() * 70, y: 0, speed: 0.07 + level * 0.012 };
      updateMeteors([...ms, m]);
    };
    spawn();
    const t = setInterval(spawn, Math.max(900, 2200 - level * 180));
    return () => clearInterval(t);
  }, [running, level, updateMeteors]);

  useEffect(() => {
    if (!running || lives > 0) return;
    const newBest = score > 0 && report("typing:meteor", score);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRunning(false);
    setOver({ score, newBest });
  }, [lives, running, score, report]);

  function onType(value: string) {
    const word = value.trim().toLowerCase();
    const hit = meteorsRef.current.find((m) => m.word === word);
    if (hit) {
      updateMeteors(meteorsRef.current.filter((m) => m.id !== hit.id));
      setScore((s) => s + hit.word.length);
      setZapped((z) => z + 1);
      setInput("");
    } else setInput(value.endsWith(" ") ? "" : value);
  }

  const typing = input.trim().toLowerCase();

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Stat label="Score" value={score} />
        <Stat label="Wave" value={level + 1} />
        <Stat
          label="Shields"
          value={
            <span className="flex gap-1 pt-1" aria-label={`${lives} of ${LIVES}`}>
              {Array.from({ length: LIVES }, (_, i) => (
                <Heart key={i} aria-hidden size={16} className={i < lives ? "fill-fuchsia-400 text-fuchsia-400" : "text-white/20"} />
              ))}
            </span>
          }
        />
        <Stat label="Best" value={best["typing:meteor"] ?? "–"} />
      </div>
      <div className="notebook relative h-[22rem] overflow-hidden rounded-2xl border sm:h-[26rem]" onClick={() => inputRef.current?.focus()}>
        {meteors.map((m) => {
          const match = typing && m.word.startsWith(typing);
          return (
            <div
              key={m.id}
              className="absolute -translate-y-full rounded-lg px-2 py-1 font-mono text-base whitespace-nowrap sm:text-lg"
              style={{
                left: `${m.x}%`,
                top: `${m.y * 100}%`,
                background: "linear-gradient(180deg, rgb(139 92 246 / 0.0), rgb(139 92 246 / 0.35))",
                boxShadow: "0 8px 24px -6px rgb(192 38 211 / 0.6)",
              }}
            >
              {match ? (
                <>
                  <span className="text-fuchsia-300">{m.word.slice(0, typing.length)}</span>
                  <span className="text-white">{m.word.slice(typing.length)}</span>
                </>
              ) : (
                <span className="text-white/90">{m.word}</span>
              )}
            </div>
          );
        })}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-500 opacity-70" />
        {!running && (
          <BoardMessage title={over ? `Score ${over.score}` : "Meteor words"}>
            <p className="max-w-sm text-sm text-ink-soft">
              {over
                ? over.newBest ? "New best score!" : "The meteors got through. Have another go."
                : "Type a falling word to zap it before it lands. Space clears a typo. Three misses and it's over."}
            </p>
            <button className="btn btn-pencil mt-1" onClick={start}>
              {over ? <RotateCcw aria-hidden size={16} /> : null} {over ? "Play again" : "Start"}
            </button>
          </BoardMessage>
        )}
      </div>
      <input
        ref={inputRef}
        value={input}
        disabled={!running}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && setInput("")}
        placeholder={running ? "Type a word…" : ""}
        aria-label="Type a falling word"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-xl border border-white/15 bg-panel/70 px-4 font-mono text-lg text-white placeholder:text-ink-soft/60"
      />
    </>
  );
}
