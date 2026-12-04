"use client";
/** Math Sprint: as many right answers as you can in 60 seconds. */
import { Play, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { makeProblem, type Problem } from "@/lib/games/logic";
import { BoardMessage, GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";

const GAME = gameById("math")!;
const SECONDS = 60;

export function MathSprint() {
  const { best, report } = useBestScores();
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [problem, setProblem] = useState<Problem>({ text: "", answer: 0 });
  const [value, setValue] = useState("");
  const [correct, setCorrect] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [flash, setFlash] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const left = phase === "playing" ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : phase === "ready" ? SECONDS : 0;

  const start = () => {
    const t = Date.now();
    setProblem(makeProblem(0));
    setValue("");
    setCorrect(0);
    setSkipped(0);
    setEndsAt(t + SECONDS * 1000);
    setNow(t);
    setNewBest(false);
    setPhase("playing");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (phase !== "playing") return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "playing" || left > 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("over");
    setNewBest(correct > 0 && report("math", correct));
  }, [phase, left, correct, report]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(false), 250);
    return () => clearTimeout(t);
  }, [flash]);

  function onType(v: string) {
    const clean = v.replace(/[^0-9]/g, "").slice(0, 4);
    if (phase === "playing" && clean !== "" && Number(clean) === problem.answer) {
      const c = correct + 1;
      setCorrect(c);
      setProblem(makeProblem(c));
      setValue("");
      setFlash(true);
    } else setValue(clean);
  }

  const skip = () => {
    setSkipped((s) => s + 1);
    setProblem(makeProblem(correct));
    setValue("");
    inputRef.current?.focus();
  };

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Time" value={`${left}s`} />
          <Stat label="Correct" value={correct} live />
          <Stat label="Best" value={best.math ?? "–"} />
        </>
      }
    >
      <div className="notebook relative flex min-h-80 flex-col items-center justify-center gap-6 rounded-2xl border p-6">
        <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-200" style={{ width: `${(left / SECONDS) * 100}%` }} />
        </div>
        <p className={`text-5xl font-semibold text-white tabular-nums transition sm:text-6xl ${flash ? "scale-110 text-fuchsia-300" : ""}`} aria-live="polite">
          {phase === "playing" ? `${problem.text} = ?` : " "}
        </p>
        <div className="flex w-full max-w-xs gap-2">
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && value && Number(value) !== problem.answer && setValue("")}
            disabled={phase !== "playing"}
            inputMode="numeric"
            autoComplete="off"
            aria-label="Your answer"
            className="min-h-14 w-full rounded-xl border border-white/15 bg-panel/70 px-4 text-center text-3xl font-semibold text-white tabular-nums"
          />
          <button className="btn btn-ghost min-h-14" onClick={skip} disabled={phase !== "playing"} aria-label="Skip this one">
            <SkipForward aria-hidden size={18} />
          </button>
        </div>
        <p className="text-sm text-ink-soft">Answers go through as soon as they are right. Problems get harder as you go.</p>
        {phase !== "playing" && (
          <BoardMessage title={phase === "over" ? `${correct} correct` : "Math Sprint"}>
            <p className="max-w-xs text-sm text-ink-soft">
              {phase === "over"
                ? `${newBest ? "New best! " : ""}${skipped ? `You skipped ${skipped}.` : "No skips!"}`
                : "Adding, taking away, times tables and dividing. You have 60 seconds."}
            </p>
            <button className="btn btn-pencil" onClick={start}>
              {phase === "over" ? <RotateCcw aria-hidden size={16} /> : <Play aria-hidden size={16} />}
              {phase === "over" ? "Play again" : "Start"}
            </button>
          </BoardMessage>
        )}
      </div>
    </GameFrame>
  );
}
