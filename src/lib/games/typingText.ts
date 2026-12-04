/** Word pools for Star Typer. */
import { type Rand, shuffle } from "./logic";

/** The most common English words: what everyday typing is made of. */
export const COMMON_WORDS: string[] = Array.from(new Set((
  "the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an " +
  "will my one all would there their what so up out if about who get which go me when make can like time no just him " +
  "know take people into year your good some could them see other than then now look only come its over think also " +
  "back after use two how our work first well way even new want because any these give day most us is was are been " +
  "has had were said did made find long down side been call world school still try last ask need feel three when " +
  "state never become between high really something most another family own leave put old while mean keep student " +
  "great begin seem country help talk where turn problem every start hand might show part against place such again " +
  "few case week company system each right program hear question during play government run small number off always " +
  "move night live point believe hold today bring happen next without before large million must home under water " +
  "room write mother area national money story young fact month different lot study book eye job word business issue " +
  "side kind four head far black long both little house yes since provide service around friend important father sit " +
  "away until power hour game often yet line end among ever stand bad lose however member pay law meet car city almost " +
  "include continue set later community much name five once white least president learn real change team minute best " +
  "several idea kid body information nothing ago lead social understand whether watch together follow parent stop face"
)
  .split(" ")
  .filter(Boolean)));

/** Longer words for later meteor waves. */
export const LONG_WORDS = (
  "planet galaxy orbit comet rocket meteor gravity science history writing reading algebra fraction equation " +
  "chemistry biology physics energy library teacher homework project question answer journey thought balance " +
  "keyboard practice language picture morning evening weekend birthday chapter summary paragraph sentence " +
  "notebook pencil eraser calendar holiday mountain volcano weather thunder rainbow island adventure mystery " +
  "telescope astronaut universe satellite midnight starlight backpack friendship challenge discover remember"
)
  .split(" ")
  .filter(Boolean);

/** A long run of random common words for the speed test. */
export function testText(count = 120, rand: Rand = Math.random): string {
  const out: string[] = [];
  while (out.length < count) out.push(...shuffle(COMMON_WORDS, rand));
  return out.slice(0, count).join(" ");
}

/** A word for a meteor; longer words show up as the level climbs. */
export function meteorWord(level: number, rand: Rand = Math.random): string {
  const useLong = rand() < Math.min(0.7, level * 0.12);
  const pool = useLong ? LONG_WORDS : COMMON_WORDS.filter((w) => w.length >= 3);
  return pool[Math.floor(rand() * pool.length)];
}
