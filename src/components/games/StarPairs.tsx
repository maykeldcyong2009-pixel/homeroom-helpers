"use client";
/** Star Pairs: a memory game. Flip two cards; matching pictures stay up. */
import {
  Atom, Cloud, Crown, Flame, Gem, Heart, Moon, Orbit, Rocket, RotateCcw, Satellite, Sparkle, Star, Sun, Telescope, Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBestScores } from "@/lib/client/games";
import { shuffle } from "@/lib/games/logic";
import { BoardMessage, GameFrame, Stat } from "./GameFrame";
import { gameById } from "./registry";

const GAME = gameById("pairs")!;
const PICTURES: Array<[string, LucideIcon]> = [
  ["star", Star], ["moon", Moon], ["sun", Sun], ["rocket", Rocket], ["orbit", Orbit], ["atom", Atom],
  ["telescope", Telescope], ["satellite", Satellite], ["gem", Gem], ["flame", Flame], ["bolt", Zap], ["heart", Heart],
  ["cloud", Cloud], ["crown", Crown],
];
const SIZES = { easy: { pairs: 8, cols: "grid-cols-4 max-w-md" }, hard: { pairs: 12, cols: "grid-cols-4 sm:grid-cols-6 max-w-xl" } } as const;
type Size = keyof typeof SIZES;

interface Card {
  key: number;
  pic: number;
}

function deal(size: Size): Card[] {
  const pics = shuffle(PICTURES.map((_, i) => i)).slice(0, SIZES[size].pairs);
  return shuffle([...pics, ...pics]).map((pic, key) => ({ key, pic }));
}

export function StarPairs() {
  const { best, report } = useBestScores();
  const [size, setSize] = useState<Size>("easy");
  const [cards, setCards] = useState<Card[]>([]);
  const [up, setUp] = useState<number[]>([]);
  const [found, setFound] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const newGame = useCallback((s: Size) => {
    if (timer.current) clearTimeout(timer.current);
    setCards(deal(s));
    setUp([]);
    setFound(new Set());
    setMoves(0);
    setNewBest(false);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => newGame(size), [newGame, size]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const done = cards.length > 0 && found.size === cards.length / 2;

  const flip = (i: number) => {
    if (up.length === 2 || up.includes(i) || found.has(cards[i].pic)) return;
    const next = [...up, i];
    setUp(next);
    if (next.length < 2) return;
    const m = moves + 1;
    setMoves(m);
    const [a, b] = next;
    if (cards[a].pic === cards[b].pic) {
      const f = new Set(found).add(cards[a].pic);
      setFound(f);
      setUp([]);
      if (f.size === cards.length / 2) setNewBest(report(`pairs:${size}`, m, true));
    } else {
      timer.current = setTimeout(() => setUp([]), 800);
    }
  };

  return (
    <GameFrame
      game={GAME}
      stats={
        <>
          <Stat label="Moves" value={moves} />
          <Stat label="Pairs" value={`${found.size}/${SIZES[size].pairs}`} live />
          <Stat label="Best" value={best[`pairs:${size}`] ?? "–"} />
          <div className="ml-auto flex gap-1" role="group" aria-label="Board size">
            {(["easy", "hard"] as Size[]).map((s) => (
              <button
                key={s}
                aria-pressed={size === s}
                onClick={() => (s === size ? newGame(s) : setSize(s))}
                className={`btn min-h-10 px-3 capitalize ${size === s ? "btn-chalk ring-1 ring-chalk" : "btn-ghost"}`}
              >
                {s === "easy" ? "16 cards" : "24 cards"}
              </button>
            ))}
          </div>
        </>
      }
    >
      <div className={`relative mx-auto grid w-full gap-2 sm:gap-3 ${SIZES[size].cols}`}>
        {cards.map((c, i) => {
          const shown = up.includes(i) || found.has(c.pic);
          const [name, Icon] = PICTURES[c.pic];
          return (
            <button
              key={c.key}
              onClick={() => flip(i)}
              aria-label={shown ? name : `Card ${i + 1}, face down`}
              aria-pressed={shown}
              className="flip aspect-square"
            >
              <span className={`flip-inner relative block h-full w-full ${shown ? "is-flipped" : ""}`}>
                <span className="flip-face absolute inset-0 flex items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-[#3b1f73] to-[#4a1550] hover:border-white/30">
                  <Sparkle aria-hidden size={18} className="text-white/25" />
                </span>
                <span
                  className={`flip-face flip-back absolute inset-0 flex items-center justify-center rounded-xl border ${
                    found.has(c.pic) ? "border-fuchsia-400/70 bg-[#4a1d5e]" : "border-white/25 bg-[#2a1d45]"
                  }`}
                >
                  <Icon aria-hidden strokeWidth={1.75} className="size-1/2 text-white" />
                </span>
              </span>
            </button>
          );
        })}
        {done && (
          <BoardMessage title={`All pairs in ${moves} moves`}>
            {newBest && <p className="text-ink-soft">New best!</p>}
            <button className="btn btn-pencil" onClick={() => newGame(size)}>
              <RotateCcw aria-hidden size={16} /> Play again
            </button>
          </BoardMessage>
        )}
      </div>
    </GameFrame>
  );
}
