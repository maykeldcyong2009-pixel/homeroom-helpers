"use client";
/**
 * Friendly notice shown when a Helper is rate-limited ("on a break") or not
 * answering, with one-tap buttons to switch to a similar Helper.
 */
import { CircleHelp, Coffee, RotateCcw, Timer, TriangleAlert, Users } from "lucide-react";
import { useHelpers } from "@/lib/client/helpers-context";
import type { UiMessage } from "@/lib/client/messages";
import { HelperAvatar } from "./HelperCard";

interface Props {
  error: NonNullable<UiMessage["error"]>;
  onSwitch: (helperId: string) => void;
  onPickOther: () => void;
  onRetry?: () => void;
}

export function BusyNotice({ error, onSwitch, onPickOther, onRetry }: Props) {
  const { byId } = useHelpers();
  const suggestions = error.suggestions.map((id) => byId(id)).filter((h) => h && h.status === "free");
  const Icon = error.kind === "busy" ? Coffee : error.kind === "too_fast" ? Timer : error.kind === "bad_request" ? CircleHelp : TriangleAlert;

  return (
    <div role="alert" className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-4">
      <p className="flex items-start gap-2 text-base font-medium text-amber-200">
        <Icon aria-hidden size={18} className="mt-0.5 shrink-0" />
        <span>{error.message}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.slice(0, 3).map((h, i) =>
          h ? (
            <button
              key={h.id}
              type="button"
              onClick={() => onSwitch(h.id)}
              className={`btn ${i === 0 ? "btn-chalk" : "btn-ghost"} pl-2`}
            >
              <HelperAvatar helper={h} size="sm" />
              Switch to {h.nickname}
            </button>
          ) : null,
        )}
        <button type="button" onClick={onPickOther} className="btn btn-ghost">
          <Users aria-hidden size={16} /> Pick someone else
        </button>
        {onRetry && (error.kind === "too_fast" || error.kind === "server") && (
          <button type="button" onClick={onRetry} className="btn btn-ghost">
            <RotateCcw aria-hidden size={16} /> Try again
          </button>
        )}
      </div>
    </div>
  );
}
