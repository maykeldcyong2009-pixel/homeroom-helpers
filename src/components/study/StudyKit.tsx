"use client";
/**
 * The Study Kit drawer (Pomodoro timer, flashcards, notebook) plus its toggle
 * button. Lives in the layout so the timer keeps running on every page.
 */
import { BookOpen, Layers, Timer, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useIsClient } from "@/lib/client/store";
import { useStudyKit, type StudyTab } from "@/lib/client/study";
import { Flashcards } from "./Flashcards";
import { Notebook } from "./Notebook";
import { fmt, Pomodoro, usePomodoroTicker } from "./Pomodoro";

const TABS: Array<{ id: StudyTab; label: string; Icon: typeof Timer }> = [
  { id: "timer", label: "Timer", Icon: Timer },
  { id: "cards", label: "Flashcards", Icon: Layers },
  { id: "notebook", label: "Notebook", Icon: BookOpen },
];

/** Header button that opens the kit (shows the countdown while a timer runs). */
export function StudyKitButton() {
  const isClient = useIsClient();
  const { openKit } = useStudyKit();
  const timer = usePomodoroTicker({ handleEnd: false });
  return (
    <button type="button" onClick={() => openKit()} className="btn btn-ghost ml-1 px-3 text-sm" aria-label="Open Study Kit">
      <Timer aria-hidden size={17} strokeWidth={1.75} />
      {isClient && timer.running ? (
        <span className="tabular-nums">{fmt(timer.remaining)}</span>
      ) : (
        <span className="hidden sm:inline">Study Kit</span>
      )}
    </button>
  );
}

export function StudyKitDrawer() {
  const { open, tab, openKit, closeKit } = useStudyKit();
  // The drawer is always mounted, so it owns the "time's up" handling.
  const timer = usePomodoroTicker({ handleEnd: true });
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeKit();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [open, closeKit]);

  return (
    <>
      {/* Backdrop */}
      <div
        aria-hidden
        onClick={closeKit}
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Study Kit"
        inert={!open}
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-white/10 bg-paper/95 shadow-2xl shadow-black/60 outline-none backdrop-blur-xl transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-5 py-3 text-white">
          <h2 className="text-lg font-semibold">Study Kit</h2>
          <button type="button" onClick={closeKit} className="btn btn-ghost">
            Close <X aria-hidden size={16} />
          </button>
        </div>
        <div role="tablist" aria-label="Study tools" className="flex gap-1 border-b border-white/10 px-2 pt-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => openKit(t.id)}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-t-lg px-2 text-sm font-medium transition ${tab === t.id ? "bg-white/10 text-white" : "text-ink-soft hover:bg-white/5"}`}
            >
              <t.Icon aria-hidden size={15} strokeWidth={1.75} /> {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="flex-1 overflow-y-auto p-5">
          {tab === "timer" && <Pomodoro timer={timer} />}
          {tab === "cards" && <Flashcards />}
          {tab === "notebook" && <Notebook />}
        </div>
      </aside>
    </>
  );
}
