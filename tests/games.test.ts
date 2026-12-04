import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accuracy, cometNew, cometStep, cometTurn, compareTyped, fusionCanMove, fusionSlide, keyMarks, makeProblem,
  scoreGuess, unpackWords, wpm,
} from "../src/lib/games/logic";
import { ANSWERS } from "../src/lib/games/words";
import { COMMON_WORDS, meteorWord, testText } from "../src/lib/games/typingText";

/** Small seeded random so tests are repeatable. */
function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

test("fusion: tiles slide and fuse once per move", () => {
  const row = (a: number[]) => [...a, ...Array(12).fill(0)];
  assert.deepEqual(fusionSlide(row([2, 2, 2, 2]), "left").board.slice(0, 4), [4, 4, 0, 0]);
  assert.deepEqual(fusionSlide(row([2, 2, 4, 0]), "left").board.slice(0, 4), [4, 4, 0, 0]);
  assert.deepEqual(fusionSlide(row([0, 2, 0, 2]), "right").board.slice(0, 4), [0, 0, 0, 4]);
  assert.deepEqual(fusionSlide(row([4, 4, 8, 0]), "left"), { board: row([8, 8, 0, 0]), gained: 8, moved: true });
  assert.equal(fusionSlide(row([2, 4, 8, 16]), "left").moved, false);
});

test("fusion: up/down use columns", () => {
  const b = Array(16).fill(0);
  b[0] = 2;
  b[12] = 2;
  const up = fusionSlide(b, "up").board;
  assert.equal(up[0], 4);
  assert.equal(up[12], 0);
  const down = fusionSlide(b, "down").board;
  assert.equal(down[12], 4);
});

test("fusion: game over only when nothing can move", () => {
  const stuck = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(fusionCanMove(stuck), false);
  const one = stuck.slice();
  one[1] = 2;
  assert.equal(fusionCanMove(one), true);
});

test("word orbit: marks hits, near letters and repeated letters correctly", () => {
  assert.deepEqual(scoreGuess("crane", "crane"), ["hit", "hit", "hit", "hit", "hit"]);
  assert.deepEqual(scoreGuess("nacre", "crane"), ["near", "near", "near", "near", "hit"]);
  // Only one L in the answer: the second guessed L is a miss.
  assert.deepEqual(scoreGuess("hello", "light"), ["near", "miss", "near", "miss", "miss"]);
  assert.deepEqual(scoreGuess("llama", "hello"), ["near", "near", "miss", "miss", "miss"]);
  // A hit uses up the letter before near letters are counted.
  assert.deepEqual(scoreGuess("geese", "those"), ["miss", "miss", "miss", "hit", "hit"]);
  assert.equal(keyMarks(["hello", "light"], "light").l, "hit");
});

test("word orbit: answers are 5 letters and the packed list unpacks", () => {
  assert.ok(ANSWERS.length > 400);
  assert.ok(ANSWERS.every((w) => /^[a-z]{5}$/.test(w)));
  assert.equal(new Set(ANSWERS).size, ANSWERS.length);
  const set = unpackWords("crane\nhelloworld");
  assert.deepEqual([...set], ["crane", "hello", "world"]);
});

test("star typer: wpm, accuracy and comparing text", () => {
  assert.equal(wpm(250, 60000), 50);
  assert.equal(wpm(125, 30000), 50);
  assert.equal(wpm(10, 0), 0);
  assert.equal(accuracy(0, 0), 100);
  assert.equal(accuracy(9, 10), 90);
  assert.deepEqual(compareTyped("the cat", "thx c"), { correct: 4, wrong: 1 });
  const text = testText(50, seeded(3));
  assert.equal(text.split(" ").length, 50);
  assert.equal(new Set(COMMON_WORDS).size, COMMON_WORDS.length);
  assert.ok(meteorWord(0, seeded(5)).length >= 3);
});

test("math sprint: answers are right and whole numbers", () => {
  const rand = seeded(7);
  for (let level = 0; level < 40; level++) {
    for (let i = 0; i < 20; i++) {
      const p = makeProblem(level, rand);
      const [a, op, b] = p.text.split(" ");
      const x = Number(a);
      const y = Number(b);
      const want = op === "+" ? x + y : op === "−" ? x - y : op === "×" ? x * y : x / y;
      assert.equal(p.answer, want, p.text);
      assert.ok(Number.isInteger(p.answer) && p.answer >= 0, p.text);
    }
  }
});

test("comet: moves, grows on stardust, ends on walls and its tail", () => {
  let s = cometNew(10, seeded(2));
  const head = s.body[0];
  s = { ...s, food: [head[0] + 1, head[1]] };
  s = cometStep(s, seeded(4));
  assert.equal(s.score, 1);
  assert.equal(s.body.length, 4);
  // Can't reverse straight into the tail.
  assert.equal(cometTurn(s, "left", "right").dir, "right");
  // Run into the right wall.
  for (let i = 0; i < 10 && s.alive; i++) s = cometStep({ ...s, food: [0, 0] });
  assert.equal(s.alive, false);
  // Curl into own tail.
  let t = { ...cometNew(10), body: [[5, 5], [4, 5], [4, 4], [5, 4], [6, 4]] as Array<[number, number]>, food: [0, 0] as [number, number] };
  t = cometStep({ ...t, dir: "up" });
  assert.equal(t.alive, false);
});
