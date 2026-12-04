"use client";
/** Fusion: slide the grid, fuse equal numbers, aim for 2048. */
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { type Dir, FUSION_GOAL, fusionAddTile, fusionCanMove, fusionNewBoard, fusionSlide } from "@/lib/games/logic";
import { BoardMessage, GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";
import { useDirections } from "./useSwipe";

const GAME = gameById("fusion")!;

/** Tile look by value: violet for small numbers, through pink, to gold. */
function tileStyle(v: number): React.CSSProperties {
  const step = Math.log2(v); // 1..11+
  const colors = [
    "#3b2470", "#4c2a91", "#5b21b6", "#6d28d9", "#7c3aed", "#9333ea",
    "#a21caf", "#c026d3", "#db2777", "#e11d48", "#f59e0b", "#fbbf24",
  ];
  const c = colors[Math.min(colors.length - 1, step - 1)];
  return {
    background: `linear-gradient(145deg, ${c}, color-mix(in srgb, ${c} 70%, black))`,
    boxShadow: step >= 6 ? `0 0 ${8 + step * 2}px ${c}` : "inset 0 1px 0 rgb(255 255 255 / 0.08)",
  };
}

export function Fusion() {
  const { best, report } = useBestScores();
  const [board, setBoard] = useState<number[]>(() => Array(16).fill(0));
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [won, setWon] = useState<"no" | "showing" | "kept">("no");

  const newGame = useCallback(() => {
    setBoard(fusionNewBoard());
    setScore(0);
    setOver(false);
    setWon("no");
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => newGame(), [newGame]);

  const move = (d: Dir) => {
    if (over || won === "showing") return;
    const r = fusionSlide(board, d);
    if (!r.moved) return;
    const next = fusionAddTile(r.board);
    const total = score + r.gained;
    setBoard(next);
    setScore(total);
    if (r.gained) report("fusion", total);
    if (won === "no" && next.some((v) => v >= FUSION_GOAL)) setWon("showing");
    if (!fusionCanMove(next)) setOver(true);
  };
  const handlers = useDirections(move);

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Score" value={score} live />
          <Stat label="Best" value={best.fusion ?? "–"} />
          <button className="btn btn-ghost ml-auto" onClick={newGame}>
            <RotateCcw aria-hidden size={16} /> New game
          </button>
        </>
      }
    >
      <div
        {...handlers}
        className="relative mx-auto grid aspect-square w-full max-w-md touch-none grid-cols-4 grid-rows-4 gap-2.5 rounded-2xl border border-white/10 bg-panel/70 p-2.5 backdrop-blur-md select-none sm:gap-3 sm:p-3"
        aria-label="Fusion board. Use the arrow keys or swipe."
        role="application"
      >
        {board.map((v, i) => (
          <div
            key={i}
            className="flex items-center justify-center rounded-xl bg-white/[0.04] font-semibold text-white tabular-nums"
            style={v ? tileStyle(v) : undefined}
          >
            {v ? (
              <span className={v >= 1024 ? "text-2xl sm:text-3xl" : v >= 128 ? "text-3xl sm:text-4xl" : "text-3xl sm:text-5xl"}>{v}</span>
            ) : null}
          </div>
        ))}
        {over && (
          <BoardMessage title="No moves left">
            <p className="text-ink-soft">Final score {score}</p>
            <button className="btn btn-pencil" onClick={newGame}>
              <RotateCcw aria-hidden size={16} /> Play again
            </button>
          </BoardMessage>
        )}
        {won === "showing" && !over && (
          <BoardMessage title={`You made ${FUSION_GOAL}!`}>
            <div className="flex gap-2">
              <button className="btn btn-pencil" onClick={() => setWon("kept")}>Keep going</button>
              <button className="btn btn-ghost" onClick={newGame}>New game</button>
            </div>
          </BoardMessage>
        )}
      </div>
      <p className="text-center text-sm text-ink-soft">Arrow keys or WASD on a keyboard, swipe on a phone. Two equal numbers that touch fuse into one.</p>
    </GameFrame>
  );
}
