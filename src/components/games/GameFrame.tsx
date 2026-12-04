/** Shared page frame for a mini-game: back link, title, stats row and the board. */
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { GameInfo } from "./registry";

export function GameFrame({ game, stats, children }: { game: GameInfo; stats?: ReactNode; children: ReactNode }) {
  const { Icon } = game;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3.5 px-4 py-4 sm:gap-5 sm:px-6 sm:py-10">
      <Link href="/games" className="inline-flex w-fit items-center gap-1.5 rounded-lg text-sm text-ink-soft hover:text-white">
        <ArrowLeft aria-hidden size={16} /> All games
      </Link>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-9 items-center justify-center rounded-lg text-white sm:size-11 sm:rounded-xl shadow-lg shadow-black/40"
          style={{ background: `linear-gradient(135deg, ${game.tint[0]}, ${game.tint[1]})` }}
        >
          <Icon className="size-[18px] sm:size-[22px]" strokeWidth={1.75} />
        </span>
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-3xl">{game.name}</h1>
          <p className="text-xs leading-snug text-ink-soft sm:text-sm">{game.blurb}</p>
        </div>
      </div>
      {stats && <div className="flex flex-wrap gap-1.5 sm:gap-2">{stats}</div>}
      {children}
    </div>
  );
}

/** A small "label: value" pill for the stats row. */
export function Stat({ label, value, live }: { label: string; value: ReactNode; live?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 basis-0 flex-col rounded-xl border border-white/10 bg-panel/60 px-2 py-1 backdrop-blur-md sm:min-w-20 sm:flex-none sm:basis-auto sm:px-3 sm:py-1.5">
      <span className="truncate text-[10px] font-medium tracking-wide text-ink-soft uppercase sm:text-[11px]">{label}</span>
      <span className="truncate text-base font-semibold text-white tabular-nums sm:text-lg" aria-live={live ? "polite" : undefined}>
        {value}
      </span>
    </div>
  );
}

/** Overlay shown on top of a board between rounds. */
export function BoardMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-paper/80 p-6 text-center backdrop-blur-sm">
      <p className="text-2xl font-semibold text-white" role="status">{title}</p>
      {children}
    </div>
  );
}
