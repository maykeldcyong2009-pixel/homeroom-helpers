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
};

export function GamesHub() {
  const { best } = useBestScores();
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {GAMES.map((g) => {
        const key = CARD_SCORE[g.id].find((k) => best[k] !== undefined);
        const { Icon } = g;
        return (
          <li key={g.id}>
            <Link
              href={`/games/${g.id}`}
              className="index-card group flex h-full flex-col gap-4 rounded-2xl border border-white/10 p-5 transition hover:-translate-y-0.5 hover:border-white/25"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  aria-hidden
                  className="inline-flex size-12 items-center justify-center rounded-xl text-white shadow-lg shadow-black/40"
                  style={{ background: `linear-gradient(135deg, ${g.tint[0]}, ${g.tint[1]})` }}
                >
                  <Icon size={24} strokeWidth={1.75} />
                </span>
                {key && (
                  <span className="badge badge-quiet">
                    <Trophy aria-hidden size={12} /> {g.id === "cafe" ? `$${best[key].toFixed(2)}` : g.id === "tycoon" ? `$${formatNum(best[key])}` : formatNum(best[key])} {g.bestLabel}
                  </span>
                )}
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-white">{g.name}</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{g.blurb}</p>
              </div>
              <span className="flex items-center gap-1.5 text-sm font-medium text-white">
                Play <ArrowRight aria-hidden size={16} className="transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
