/** The Games section: one entry per mini-game (route /games/<id>). */
import { ALargeSmall, Grid2x2, Keyboard, Orbit, SquareStack, Timer, type LucideIcon } from "lucide-react";

export interface GameInfo {
  id: GameId;
  name: string;
  blurb: string;
  /** What the best score means, shown on the hub card. */
  bestLabel: string;
  Icon: LucideIcon;
  /** Two gradient stops for the card's icon tile. */
  tint: [string, string];
}

export type GameId = "typing" | "words" | "fusion" | "comet" | "pairs" | "math";

export const GAMES: GameInfo[] = [
  {
    id: "typing",
    name: "Star Typer",
    blurb: "Build real typing speed. Take a timed test or zap falling meteor words.",
    bestLabel: "WPM",
    Icon: Keyboard,
    tint: ["#7c3aed", "#3b82f6"],
  },
  {
    id: "words",
    name: "Word Orbit",
    blurb: "Find the hidden 5-letter word in 6 guesses. Colors show how close you are.",
    bestLabel: "streak",
    Icon: ALargeSmall,
    tint: ["#6d28d9", "#2563eb"],
  },
  {
    id: "fusion",
    name: "Fusion",
    blurb: "Slide the grid and fuse matching numbers. Can you reach 2048?",
    bestLabel: "points",
    Icon: Grid2x2,
    tint: ["#9333ea", "#f59e0b"],
  },
  {
    id: "comet",
    name: "Comet Trail",
    blurb: "Steer a comet through space, collect stardust and don't cross your own tail.",
    bestLabel: "stardust",
    Icon: Orbit,
    tint: ["#4f46e5", "#06b6d4"],
  },
  {
    id: "pairs",
    name: "Star Pairs",
    blurb: "Flip the cards and match every pair in as few moves as you can.",
    bestLabel: "moves",
    Icon: SquareStack,
    tint: ["#a855f7", "#4f46e5"],
  },
  {
    id: "math",
    name: "Math Sprint",
    blurb: "60 seconds of quick math. Every right answer adds to your score.",
    bestLabel: "correct",
    Icon: Timer,
    tint: ["#7c3aed", "#10b981"],
  },
];

export const gameById = (id: string) => GAMES.find((g) => g.id === id);
