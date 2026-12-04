/**
 * Pure game rules for the mini-games (no React, no DOM), so they can be unit
 * tested. Randomness is passed in as `rand` (defaults to Math.random).
 */
export type Rand = () => number;
export type Dir = "up" | "down" | "left" | "right";

// ---------------------------------------------------------------- Fusion
// A 4x4 grid stored row by row; 0 = empty cell.

export const FUSION_SIZE = 4;
export const FUSION_GOAL = 2048;

function fusionLines(dir: Dir): number[][] {
  const n = FUSION_SIZE;
  const lines: number[][] = [];
  for (let i = 0; i < n; i++) {
    const line: number[] = [];
    for (let j = 0; j < n; j++) {
      // Each line lists cell indexes in the order tiles travel towards.
      if (dir === "left") line.push(i * n + j);
      else if (dir === "right") line.push(i * n + (n - 1 - j));
      else if (dir === "up") line.push(j * n + i);
      else line.push((n - 1 - j) * n + i);
    }
    lines.push(line);
  }
  return lines;
}

/** Slides every tile towards `dir`, fusing equal neighbours once per move. */
export function fusionSlide(board: number[], dir: Dir): { board: number[]; gained: number; moved: boolean } {
  const next = board.slice();
  let gained = 0;
  for (const line of fusionLines(dir)) {
    const tiles = line.map((i) => board[i]).filter((v) => v !== 0);
    const out: number[] = [];
    for (let k = 0; k < tiles.length; k++) {
      if (k + 1 < tiles.length && tiles[k] === tiles[k + 1]) {
        out.push(tiles[k] * 2);
        gained += tiles[k] * 2;
        k++;
      } else out.push(tiles[k]);
    }
    line.forEach((cell, k) => (next[cell] = out[k] ?? 0));
  }
  const moved = next.some((v, i) => v !== board[i]);
  return { board: next, gained, moved };
}

/** Drops a 2 (or sometimes a 4) into a random empty cell. */
export function fusionAddTile(board: number[], rand: Rand = Math.random): number[] {
  const empty = board.flatMap((v, i) => (v === 0 ? [i] : []));
  if (!empty.length) return board;
  const next = board.slice();
  next[empty[Math.floor(rand() * empty.length)]] = rand() < 0.9 ? 2 : 4;
  return next;
}

export function fusionNewBoard(rand: Rand = Math.random): number[] {
  return fusionAddTile(fusionAddTile(Array(FUSION_SIZE * FUSION_SIZE).fill(0), rand), rand);
}

export function fusionCanMove(board: number[]): boolean {
  return (["up", "down", "left", "right"] as Dir[]).some((d) => fusionSlide(board, d).moved);
}

// ---------------------------------------------------------------- Word Orbit

export type Mark = "hit" | "near" | "miss";

/** Colors for one guess: hit = right letter, right spot; near = in the word elsewhere. */
export function scoreGuess(guess: string, answer: string): Mark[] {
  const g = guess.toLowerCase();
  const a = answer.toLowerCase();
  const marks: Mark[] = Array(g.length).fill("miss");
  const left: Record<string, number> = {};
  for (let i = 0; i < a.length; i++) {
    if (g[i] === a[i]) marks[i] = "hit";
    else left[a[i]] = (left[a[i]] ?? 0) + 1;
  }
  for (let i = 0; i < g.length; i++) {
    if (marks[i] === "hit") continue;
    if (left[g[i]]) {
      marks[i] = "near";
      left[g[i]]--;
    }
  }
  return marks;
}

/** Best mark seen so far for each letter, for coloring the on-screen keyboard. */
export function keyMarks(guesses: string[], answer: string): Record<string, Mark> {
  const rank: Record<Mark, number> = { miss: 0, near: 1, hit: 2 };
  const out: Record<string, Mark> = {};
  for (const g of guesses) {
    scoreGuess(g, answer).forEach((m, i) => {
      const ch = g[i].toLowerCase();
      if (!out[ch] || rank[m] > rank[out[ch]]) out[ch] = m;
    });
  }
  return out;
}

/** Splits the packed word file (5-letter words with no separators) into a Set. */
export function unpackWords(packed: string): Set<string> {
  const clean = packed.replace(/[^a-z]/g, "");
  const set = new Set<string>();
  for (let i = 0; i + 5 <= clean.length; i += 5) set.add(clean.slice(i, i + 5));
  return set;
}

// ---------------------------------------------------------------- Star Typer

/** Words per minute, using the standard "5 characters = 1 word". */
export function wpm(correctChars: number, ms: number): number {
  if (ms <= 0) return 0;
  return Math.round(correctChars / 5 / (ms / 60000));
}

/** Percent of keystrokes that were right (100 when nothing was typed). */
export function accuracy(correct: number, total: number): number {
  return total === 0 ? 100 : Math.round((correct / total) * 100);
}

/** Compares typed text against the target, character by character. */
export function compareTyped(target: string, typed: string): { correct: number; wrong: number } {
  let correct = 0;
  let wrong = 0;
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] === target[i]) correct++;
    else wrong++;
  }
  return { correct, wrong };
}

// ---------------------------------------------------------------- Math Sprint

export interface Problem {
  text: string;
  answer: number;
}

const int = (rand: Rand, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

/** A problem that gets harder as `level` (number answered right) grows. */
export function makeProblem(level: number, rand: Rand = Math.random): Problem {
  const tier = Math.min(4, Math.floor(level / 5));
  const kind = int(rand, 0, Math.min(3, tier));
  const big = tier >= 3 ? 99 : tier >= 1 ? 30 : 12;
  if (kind === 0) {
    const a = int(rand, 1, big);
    const b = int(rand, 1, big);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (kind === 1) {
    const a = int(rand, 2, big);
    const b = int(rand, 1, a);
    return { text: `${a} − ${b}`, answer: a - b };
  }
  const t = tier >= 4 ? 15 : 12;
  const a = int(rand, 2, t);
  const b = int(rand, 2, t);
  if (kind === 2) return { text: `${a} × ${b}`, answer: a * b };
  return { text: `${a * b} ÷ ${a}`, answer: b };
}

// ---------------------------------------------------------------- Comet Trail

export interface CometState {
  /** Body cells as [x, y]; index 0 is the head. */
  body: Array<[number, number]>;
  dir: Dir;
  food: [number, number];
  size: number;
  alive: boolean;
  score: number;
}

const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

function placeFood(body: Array<[number, number]>, size: number, rand: Rand): [number, number] {
  const taken = new Set(body.map(([x, y]) => y * size + x));
  const free: number[] = [];
  for (let i = 0; i < size * size; i++) if (!taken.has(i)) free.push(i);
  const pick = free[Math.floor(rand() * free.length)] ?? 0;
  return [pick % size, Math.floor(pick / size)];
}

export function cometNew(size = 18, rand: Rand = Math.random): CometState {
  const mid = Math.floor(size / 2);
  const body: Array<[number, number]> = [[mid, mid], [mid - 1, mid], [mid - 2, mid]];
  return { body, dir: "right", food: placeFood(body, size, rand), size, alive: true, score: 0 };
}

/** Turning straight back into your own tail is ignored. */
export function cometTurn(s: CometState, dir: Dir, lastMoved: Dir): CometState {
  return dir === OPPOSITE[lastMoved] ? s : { ...s, dir };
}

/** One tick: move, grow on stardust, end on a wall or own tail. */
export function cometStep(s: CometState, rand: Rand = Math.random): CometState {
  if (!s.alive) return s;
  const [dx, dy] = STEP[s.dir];
  const head: [number, number] = [s.body[0][0] + dx, s.body[0][1] + dy];
  const eats = head[0] === s.food[0] && head[1] === s.food[1];
  const body = eats ? s.body : s.body.slice(0, -1);
  const out = head[0] < 0 || head[1] < 0 || head[0] >= s.size || head[1] >= s.size;
  const bites = body.some(([x, y]) => x === head[0] && y === head[1]);
  if (out || bites) return { ...s, alive: false };
  const nextBody: Array<[number, number]> = [head, ...body];
  return {
    ...s,
    body: nextBody,
    food: eats ? placeFood(nextBody, s.size, rand) : s.food,
    score: s.score + (eats ? 1 : 0),
  };
}

// ---------------------------------------------------------------- Shared

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[], rand: Rand = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
