"use client";
/** Full-screen (mobile) / centered (desktop) dialog for choosing Helpers. */
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useHelpers } from "@/lib/client/helpers-context";
import type { HelperDTO } from "@/lib/shared/types";
import { HelperGrid } from "./HelperGrid";
import { ScribbleLoader } from "./ScribbleLoader";

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (h: HelperDTO) => void;
  title?: string;
  selectedIds?: string[];
  isDisabled?: (h: HelperDTO) => boolean;
  actionLabel?: string;
  /** Multi-select pickers stay open after a pick. */
  multi?: boolean;
}

export function HelperPicker({ open, onClose, onPick, title = "Pick a Helper", selectedIds, isDisabled, actionLabel = "Pick", multi }: Props) {
  const { data } = useHelpers();
  const dialogRef = useRef<HTMLDivElement>(null);

  // Escape closes; focus moves into the dialog; page behind doesn't scroll.
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-paper/95 shadow-2xl shadow-black/60 backdrop-blur-xl outline-none sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/5 px-5 py-3 text-white">
          <h2 id="picker-title" className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="btn btn-ghost">
            {multi ? "Done" : "Close"} <X aria-hidden size={16} />
          </button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-6">
          {data ? (
            <HelperGrid
              compact
              helpers={data.helpers}
              classrooms={data.classrooms}
              onPick={(h) => {
                onPick(h);
                if (!multi) onClose();
              }}
              selectedIds={selectedIds}
              isDisabled={isDisabled}
              actionLabel={actionLabel}
            />
          ) : (
            <ScribbleLoader label="Loading Helpers…" />
          )}
        </div>
      </div>
    </div>
  );
}
