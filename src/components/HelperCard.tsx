"use client";
/** Helper card: monogram avatar, nickname, specialty and small icon badges. */
import { ArrowRight, Brain, Check, Code, Coffee, Eye, Hourglass, Star, Zap } from "lucide-react";
import Link from "next/link";
import type { HelperDTO } from "@/lib/shared/types";

const ICON = { size: 13, strokeWidth: 2, "aria-hidden": true } as const;

export function SpeedBadge({ speed }: { speed: HelperDTO["speed"] }) {
  return speed === "fast" ? (
    <span className="badge badge-quiet" title="Answers quickly"><Zap {...ICON} /> Fast</span>
  ) : (
    <span className="badge badge-quiet" title="Takes its time to think carefully"><Hourglass {...ICON} /> Thorough</span>
  );
}

export function VisionBadge() {
  return (
    <span className="badge badge-quiet" title="You can send this Helper a photo">
      <Eye {...ICON} /> Sees pictures
    </span>
  );
}

export function StatusBadge({ status }: { status: HelperDTO["status"] }) {
  return status === "free" ? (
    <span className="badge bg-emerald-400/10 text-emerald-300" title="Ready to help">
      <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> Free
    </span>
  ) : (
    <span className="badge bg-amber-400/10 text-amber-300" title="This Helper is on a short break">
      <Coffee {...ICON} /> Busy
    </span>
  );
}

/** Soft, stable tint per Helper so avatars are easy to tell apart. */
const TINTS = ["#8b7bff", "#5ea8ff", "#4fd1c5", "#f59e8b", "#f6c945", "#c084fc", "#7dd3a8", "#f472b6"];
function tintFor(key: string) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Up to two letters from the nickname ("Principal Nemo" -> "PN"). */
function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

export function HelperAvatar({ helper, size = "md" }: { helper: Pick<HelperDTO, "id" | "nickname">; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "h-14 w-14 text-lg" : size === "sm" ? "h-8 w-8 text-[11px]" : "h-11 w-11 text-sm";
  const tint = tintFor(helper.id);
  return (
    <span
      aria-hidden
      className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide`}
      style={{ color: tint, background: `${tint}1f`, boxShadow: `inset 0 0 0 1px ${tint}40` }}
    >
      {initials(helper.nickname)}
    </span>
  );
}

interface Props {
  helper: HelperDTO;
  /** Called when the card's button is pressed (picker mode). */
  onPick?: (helper: HelperDTO) => void;
  /** Link target (home page mode). */
  href?: string;
  actionLabel?: string;
  selected?: boolean;
  disabled?: boolean;
}

export function HelperCard({ helper, onPick, href, actionLabel = "Study with me", selected, disabled }: Props) {
  const buttonCls = `mt-auto inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition
    ${selected ? "bg-white text-paper" : "border border-white/10 bg-white/5 text-white hover:bg-white hover:text-paper"} disabled:cursor-not-allowed disabled:opacity-40`;
  return (
    <article
      className={`index-card relative flex h-full flex-col gap-3 rounded-2xl border p-4 transition duration-200
        ${selected ? "border-white/60" : "border-white/10 hover:-translate-y-0.5 hover:border-white/25"}`}
    >
      <header className="flex items-center gap-3">
        <HelperAvatar helper={helper} />
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 truncate text-base leading-tight font-semibold text-white">
            <span className="truncate">{helper.nickname}</span>
            {helper.featured && <Star aria-label="Featured Helper" size={13} className="shrink-0 fill-amber-300 text-amber-300" />}
          </h3>
          {helper.realName !== helper.nickname && (
            <p className="truncate text-xs text-ink-soft">{helper.realName}</p>
          )}
        </div>
      </header>
      <p className="text-sm leading-relaxed text-ink-soft">{helper.specialty}</p>
      <div className="flex flex-wrap gap-1.5">
        <StatusBadge status={helper.status} />
        <SpeedBadge speed={helper.speed} />
        {helper.vision && <VisionBadge />}
        {helper.tags.includes("coding") && <span className="badge badge-quiet"><Code {...ICON} /> Coding</span>}
        {helper.tags.includes("smart") && <span className="badge badge-quiet"><Brain {...ICON} /> Smart</span>}
      </div>
      {href ? (
        <Link href={href} className={buttonCls} aria-label={`${actionLabel} with ${helper.nickname}`}>
          {actionLabel} <ArrowRight aria-hidden size={15} />
        </Link>
      ) : onPick ? (
        <button
          type="button"
          className={buttonCls}
          onClick={() => onPick(helper)}
          disabled={disabled}
          aria-pressed={selected}
          aria-label={`${selected ? "Remove" : actionLabel} ${helper.nickname}`}
        >
          {selected ? <><Check aria-hidden size={15} /> Picked</> : actionLabel}
        </button>
      ) : null}
    </article>
  );
}
