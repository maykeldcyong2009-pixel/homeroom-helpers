"use client";
/** Comet Trail: steer a comet, collect stardust, don't hit the edge or your tail. */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { type CometState, cometNew, cometStep, cometTurn, type Dir } from "@/lib/games/logic";
import { BoardMessage, GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useDirections } from "./useSwipe";

const GAME = gameById("comet")!;
const SIZE = 18;

function draw(canvas: HTMLCanvasElement, s: CometState) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const px = canvas.width;
  const cell = px / SIZE;
  ctx.clearRect(0, 0, px, px);

  // Faint grid dots
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) ctx.fillRect(x * cell + cell / 2 - 1, y * cell + cell / 2 - 1, 2, 2);

  // Stardust: a gold four-point sparkle
  const [fx, fy] = s.food;
  const cx = fx * cell + cell / 2;
  const cy = fy * cell + cell / 2;
  const r = cell * 0.42;
  ctx.save();
  ctx.shadowColor = "#fbbf24";
  ctx.shadowBlur = cell * 0.6;
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fill();
  ctx.restore();

  // Tail: fades from fuchsia to violet
  const n = s.body.length;
  for (let i = n - 1; i >= 1; i--) {
    const [x, y] = s.body[i];
    const t = i / n;
    const size = cell * (0.78 - t * 0.38);
    ctx.fillStyle = `rgba(${Math.round(192 - t * 60)}, ${Math.round(38 + t * 54)}, ${Math.round(211 + t * 35)}, ${0.95 - t * 0.6})`;
    ctx.beginPath();
    ctx.arc(x * cell + cell / 2, y * cell + cell / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head: glowing white
  const [hx, hy] = s.body[0];
  ctx.save();
  ctx.shadowColor = "#e9d5ff";
  ctx.shadowBlur = cell * 0.9;
  ctx.fillStyle = s.alive ? "#ffffff" : "#ff8a7e";
  ctx.beginPath();
  ctx.arc(hx * cell + cell / 2, hy * cell + cell / 2, cell * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function CometTrail() {
  const { best, report } = useBestScores();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef<CometState>(cometNew(SIZE, () => 0.5));
  const queue = useRef<Dir[]>([]);
  const lastMoved = useRef<Dir>("right");
  const [phase, setPhase] = useState<"ready" | "playing" | "paused" | "over">("ready");
  const [score, setScore] = useState(0);
  const [newBest, setNewBest] = useState(false);

  const paint = useCallback(() => {
    if (canvasRef.current) draw(canvasRef.current, state.current);
  }, []);

  // Size the canvas for sharp drawing on any screen.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const fit = () => {
      const w = c.clientWidth * Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(w);
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, [paint]);

  const start = () => {
    state.current = cometNew(SIZE);
    queue.current = [];
    lastMoved.current = "right";
    setScore(0);
    setNewBest(false);
    setPhase("playing");
    paint();
  };

  // Game loop: speeds up as the comet grows.
  useEffect(() => {
    if (phase !== "playing") return;
    const delay = Math.max(70, 150 - score * 3);
    const t = setInterval(() => {
      let s = state.current;
      const turn = queue.current.shift();
      if (turn) s = cometTurn(s, turn, lastMoved.current);
      s = cometStep(s);
      lastMoved.current = s.dir;
      state.current = s;
      paint();
      if (s.score !== score) setScore(s.score);
      if (!s.alive) {
        setPhase("over");
        setNewBest(s.score > 0 && report("comet", s.score));
      }
    }, delay);
    return () => clearInterval(t);
  }, [phase, score, paint, report]);

  const steer = (d: Dir) => {
    if (phase === "ready" || phase === "over") return;
    if (queue.current.length < 3) queue.current.push(d);
  };
  const handlers = useDirections(steer);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pad = (d: Dir, Icon: typeof ArrowUp, label: string, cls: string) => (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        steer(d);
      }}
      className={`flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-white active:bg-chalk ${cls}`}
    >
      <Icon aria-hidden size={22} />
    </button>
  );

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Stardust" value={score} live />
          <Stat label="Best" value={best.comet ?? "–"} />
          {(phase === "playing" || phase === "paused") && (
            <button className="btn btn-ghost ml-auto" onClick={() => setPhase(phase === "playing" ? "paused" : "playing")}>
              {phase === "playing" ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
              {phase === "playing" ? "Pause" : "Resume"}
            </button>
          )}
        </>
      }
    >
      <div {...handlers} className="relative mx-auto aspect-square w-full max-w-md touch-none select-none">
        <canvas
          ref={canvasRef}
          className="notebook h-full w-full rounded-2xl border"
          aria-label="Comet Trail board. Use the arrow keys, swipe or the buttons below."
          role="img"
        />
        {phase !== "playing" && (
          <BoardMessage title={phase === "over" ? `${score} stardust` : phase === "paused" ? "Paused" : "Comet Trail"}>
            <p className="max-w-xs text-sm text-ink-soft">
              {phase === "over"
                ? newBest ? "New best!" : "Your comet crashed. Try again?"
                : phase === "paused" ? "Press space or Resume to keep going." : "Collect the gold stardust to grow. Don't hit the edge or your own tail."}
            </p>
            {phase === "paused" ? (
              <button className="btn btn-pencil" onClick={() => setPhase("playing")}><Play aria-hidden size={16} /> Resume</button>
            ) : (
              <button className="btn btn-pencil" onClick={start}>
                {phase === "over" ? <RotateCcw aria-hidden size={16} /> : <Play aria-hidden size={16} />}
                {phase === "over" ? "Play again" : "Start"}
              </button>
            )}
          </BoardMessage>
        )}
      </div>
      <div className="mx-auto grid grid-cols-3 gap-2 sm:hidden" aria-label="Steering">
        <span />
        {pad("up", ArrowUp, "Up", "")}
        <span />
        {pad("left", ArrowLeft, "Left", "")}
        {pad("down", ArrowDown, "Down", "")}
        {pad("right", ArrowRight, "Right", "")}
      </div>
      <p className="text-center text-sm text-ink-soft">Arrow keys or WASD to steer, space to pause. On a phone, swipe the board or use the buttons.</p>
    </GameFrame>
  );
}
