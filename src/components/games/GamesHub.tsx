"use client";
/** The /games hub: a card per game with the player's best score. */
import { ArrowRight, Trophy } from "lucide-react";
import Link from "next/link";
import { useBestScores } from "@/lib/client/games";
import { formatNum } from "@/lib/games/idle";
import { GAMES, type GameId } from "./registry";

/** Which stored score to show on each card. */
const CARD_SCORE: Record<GameId, string[]> = {
  typing: ["typing:60", "typing:30"],
  words: ["words:streak"],
  fusion: ["fusion"],
  comet: ["comet"],
  pairs: ["pairs:easy", "pairs:hard"],
  math: ["math"],
  forge: ["forge"],
  tycoon: ["tycoon"],
  cafe: ["cafe"],
  geo: ["geo"],
};

export function GamesHub() {
  const { best } = useBestScores();
  return (
    <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
      {GAMES.map((g) => {
        const key = CARD_SCORE[g.id].find((k) => best[k] !== undefined);
        const { Icon } = g;
        return (
          <li key={g.id}>
            <Link
              href={`/games/${g.id}`}
              className="index-card group flex h-full flex-col gap-2.5 rounded-xl border border-white/10 p-3 transition sm:gap-4 sm:rounded-2xl sm:p-5 hover:-translate-y-0.5 hover:border-white/25"
            >
              <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-3">
                <span
                  aria-hidden
                  className="inline-flex size-9 items-center justify-center rounded-lg text-white shadow-lg shadow-black/40 sm:size-12 sm:rounded-xl"
                  style={{ background: `linear-gradient(135deg, ${g.tint[0]}, ${g.tint[1]})` }}
                >
                  <Icon className="size-[18px] sm:size-6" strokeWidth={1.75} />
                </span>
                {key && (
                  <span className="badge badge-quiet text-[0.6875rem] sm:text-xs">
                    <Trophy aria-hidden size={12} /> {g.id === "cafe" ? `$${best[key].toFixed(2)}` : g.id === "tycoon" ? `$${formatNum(best[key])}` : formatNum(best[key])} {g.bestLabel}
                  </span>
                )}
              </div>
              <div className="flex-1">
                <h2 className="text-[0.9375rem] font-semibold text-white sm:text-lg">{g.name}</h2>
                <p className="mt-1 line-clamp-3 text-xs leading-snug text-ink-soft sm:line-clamp-none sm:text-sm sm:leading-relaxed">{g.blurb}</p>
              </div>
              <span className="hidden items-center gap-1.5 text-sm font-medium text-white sm:flex">
                Play <ArrowRight aria-hidden size={16} className="transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
