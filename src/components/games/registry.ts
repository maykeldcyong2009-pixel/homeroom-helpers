/** The Games section: one entry per mini-game (route /games/<id>). */
import { ALargeSmall, Building2, CupSoda, Grid2x2, Keyboard, MapPin, Orbit, Sparkles, SquareStack, Timer, type LucideIcon } from "lucide-react";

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

export type GameId = "typing" | "words" | "fusion" | "comet" | "pairs" | "math" | "forge" | "tycoon" | "cafe" | "geo";

export const GAMES: GameInfo[] = [
  {
    id: "typing",
    name: "Star Typer",
    blurb: "Build real typing speed. Take a timed test or zap falling meteor words.",
    bestLabel: "WPM",
    Icon: Keyboard,
    tint: ["#5a5a5a", "#141414"],
  },
  {
    id: "words",
    name: "Word Orbit",
    blurb: "Find the hidden 5-letter word in 6 guesses. Colors show how close you are.",
    bestLabel: "streak",
    Icon: ALargeSmall,
    tint: ["#4a4a4a", "#0f0f0f"],
  },
  {
    id: "fusion",
    name: "Fusion",
    blurb: "Slide the grid and fuse matching numbers. Can you reach 2048?",
    bestLabel: "points",
    Icon: Grid2x2,
    tint: ["#6a6a6a", "#1a1a1a"],
  },
  {
    id: "comet",
    name: "Comet Trail",
    blurb: "Steer a comet through space, collect stardust and don't cross your own tail.",
    bestLabel: "stardust",
    Icon: Orbit,
    tint: ["#3d3d3d", "#0d0d0d"],
  },
  {
    id: "pairs",
    name: "Star Pairs",
    blurb: "Flip the cards and match every pair in as few moves as you can.",
    bestLabel: "moves",
    Icon: SquareStack,
    tint: ["#555555", "#121212"],
  },
  {
    id: "math",
    name: "Math Sprint",
    blurb: "60 seconds of quick math. Every right answer adds to your score.",
    bestLabel: "correct",
    Icon: Timer,
    tint: ["#626262", "#161616"],
  },
  {
    id: "geo",
    name: "Pinpoint",
    blurb: "See a photo of a famous place and drop a pin where you think it is. Closer pins score more.",
    bestLabel: "points",
    Icon: MapPin,
    tint: ["#585858", "#131313"],
  },
  {
    id: "forge",
    name: "Star Forge",
    blurb: "Tap the star to make stardust, then build probes, moon bases and more to make it for you.",
    bestLabel: "stardust",
    Icon: Sparkles,
    tint: ["#4f4f4f", "#111111"],
  },
  {
    id: "tycoon",
    name: "Galaxy Tycoon",
    blurb: "Start with a snack cart and grow a space business empire. Hire managers to run it for you.",
    bestLabel: "earned",
    Icon: Building2,
    tint: ["#5e5e5e", "#151515"],
  },
  {
    id: "cafe",
    name: "Comet Café",
    blurb: "Run a smoothie stand for 21 days. Read the forecast, set your price and make a profit.",
    bestLabel: "cash",
    Icon: CupSoda,
    tint: ["#454545", "#0e0e0e"],
  },
];

export const gameById = (id: string) => GAMES.find((g) => g.id === id);
