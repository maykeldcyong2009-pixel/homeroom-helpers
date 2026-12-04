"use client";
/** Word Orbit: find the hidden 5-letter word in 6 guesses. */
import { CornerDownLeft, Delete, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { useStoredState } from "@/lib/client/store";
import { keyMarks, type Mark, scoreGuess, unpackWords } from "@/lib/games/logic";
import { ANSWERS } from "@/lib/games/words";
import { GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";

const GAME = gameById("words")!;
const TRIES = 6;
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

const TILE: Record<Mark | "empty" | "typed", string> = {
  hit: "border-transparent bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40",
  near: "border-cyan-300 bg-cyan-400/10 text-cyan-100",
  miss: "border-white/5 bg-white/[0.03] text-white/35",
  typed: "border-white/40 bg-white/5 text-white",
  empty: "border-white/10 bg-transparent",
};
const KEY: Record<Mark | "none", string> = {
  hit: "bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white",
  near: "bg-cyan-400/20 text-cyan-100 ring-1 ring-cyan-300 ring-inset",
  miss: "bg-white/[0.03] text-white/30",
  none: "bg-white/10 text-white hover:bg-white/15",
};

let wordsPromise: Promise<Set<string> | null> | null = null;
function loadWords() {
  wordsPromise ??= fetch("/games/words5.txt")
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then(unpackWords)
    .catch(() => null);
  return wordsPromise;
}

const pickAnswer = () => ANSWERS[Math.floor(Math.random() * ANSWERS.length)];

export function WordOrbit() {
  const { best, report } = useBestScores();
  const [streak, setStreak] = useStoredState<number>("hh:games:words-streak", 0);
  const [answer, setAnswer] = useState("");
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [note, setNote] = useState("");
  const [shake, setShake] = useState(false);
  const [dict, setDict] = useState<Set<string> | null>(null);

  // The answer is random, so pick it on the client after the first render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setAnswer(pickAnswer()), []);
  useEffect(() => {
    loadWords().then(setDict);
  }, []);

  const won = guesses.includes(answer) && answer !== "";
  const lost = !won && guesses.length >= TRIES;
  const done = won || lost;

  const submit = useCallback(() => {
    if (done || !answer) return;
    if (current.length < 5) {
      setNote("Not enough letters");
      setShake(true);
      return;
    }
    if (dict && !dict.has(current) && !ANSWERS.includes(current)) {
      setNote("Not in the word list");
      setShake(true);
      return;
    }
    const next = [...guesses, current];
    setGuesses(next);
    setCurrent("");
    if (current === answer) {
      const s = streak + 1;
      setStreak(s);
      report("words:streak", s);
      setNote(["Genius!", "Brilliant!", "Great job!", "Nice!", "Good one!", "Phew, got it!"][next.length - 1]);
    } else if (next.length >= TRIES) {
      setStreak(0);
      setNote(`The word was ${answer.toUpperCase()}`);
    }
  }, [done, answer, current, dict, guesses, streak, setStreak, report]);

  const press = useCallback(
    (key: string) => {
      if (done) return;
      setNote("");
      if (key === "enter") submit();
      else if (key === "back") setCurrent((c) => c.slice(0, -1));
      else if (/^[a-z]$/.test(key)) setCurrent((c) => (c.length < 5 ? c + key : c));
    },
    [done, submit],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]")) return;
      const k = e.key === "Enter" ? "enter" : e.key === "Backspace" ? "back" : e.key.toLowerCase();
      if (k === "enter" || k === "back" || /^[a-z]$/.test(k)) {
        e.preventDefault();
        press(k);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(false), 400);
    return () => clearTimeout(t);
  }, [shake]);

  const newGame = () => {
    setAnswer(pickAnswer());
    setGuesses([]);
    setCurrent("");
    setNote("");
  };

  const marks = keyMarks(guesses, answer);

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Streak" value={streak} />
          <Stat label="Best streak" value={best["words:streak"] ?? "–"} />
          <Stat label="Guess" value={`${Math.min(guesses.length + (done ? 0 : 1), TRIES)}/${TRIES}`} />
        </>
      }
    >
      <div className="flex flex-col items-center gap-5">
        <div className="grid gap-1.5" role="grid" aria-label="Guesses">
          {Array.from({ length: TRIES }, (_, row) => {
            const word = row < guesses.length ? guesses[row] : row === guesses.length ? current : "";
            const scored = row < guesses.length ? scoreGuess(word, answer) : null;
            return (
              <div key={row} role="row" className={`flex gap-1.5 ${row === guesses.length && shake ? "animate-[shake_0.35s]" : ""}`}>
                {Array.from({ length: 5 }, (_, i) => {
                  const ch = word[i] ?? "";
                  const style = scored ? scored[i] : ch ? "typed" : "empty";
                  return (
                    <div
                      key={i}
                      role="gridcell"
                      aria-label={ch ? `${ch}${scored ? `, ${scored[i] === "hit" ? "right spot" : scored[i] === "near" ? "wrong spot" : "not in word"}` : ""}` : "empty"}
                      className={`flex size-13 items-center justify-center rounded-xl border-2 text-2xl font-semibold uppercase transition sm:size-15 ${TILE[style]}`}
                    >
                      {ch}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        <p role="status" className="min-h-6 text-center text-sm font-medium text-white">{note}</p>

        {done && (
          <button className="btn btn-pencil" onClick={newGame}>
            <RotateCcw aria-hidden size={16} /> New word
          </button>
        )}

        <div className="flex w-full max-w-lg flex-col gap-1.5" aria-label="Keyboard">
          {ROWS.map((row, r) => (
            <div key={row} className="flex justify-center gap-1">
              {r === 2 && (
                <button onClick={() => press("enter")} className={`flex h-13 min-w-14 items-center justify-center rounded-lg px-2 text-xs font-semibold ${KEY.none}`} aria-label="Enter">
                  <CornerDownLeft aria-hidden size={18} />
                </button>
              )}
              {row.split("").map((k) => (
                <button
                  key={k}
                  onClick={() => press(k)}
                  className={`flex h-13 flex-1 items-center justify-center rounded-lg text-base font-semibold uppercase transition sm:max-w-11 ${KEY[marks[k] ?? "none"]}`}
                >
                  {k}
                </button>
              ))}
              {r === 2 && (
                <button onClick={() => press("back")} className={`flex h-13 min-w-14 items-center justify-center rounded-lg px-2 ${KEY.none}`} aria-label="Delete letter">
                  <Delete aria-hidden size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
        <p className="text-center text-xs text-ink-soft">
          <span className="mr-1 inline-block size-3 rounded bg-gradient-to-br from-violet-500 to-fuchsia-600 align-middle" /> right letter, right spot
          <span className="mr-1 ml-3 inline-block size-3 rounded border-2 border-cyan-300 align-middle" /> in the word, wrong spot
        </p>
      </div>
    </GameFrame>
  );
}
