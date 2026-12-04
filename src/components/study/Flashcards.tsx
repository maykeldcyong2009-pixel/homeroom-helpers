"use client";
/** Flashcard maker + flip-through study mode (saved in localStorage). */
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { newId } from "@/lib/client/store";
import { useFlashcards, useStudyKit } from "@/lib/client/study";
import { Markdown } from "../Markdown";

export function Flashcards() {
  // Re-mount the maker whenever "Make flashcard" sends a new draft, so it pre-fills.
  const { draft } = useStudyKit();
  return <FlashcardsInner key={draft?.id ?? "blank"} initial={draft} />;
}

function FlashcardsInner({ initial }: { initial: { front: string; back: string } | null }) {
  const [cards, setCards] = useFlashcards();
  const [front, setFront] = useState(initial?.front ?? "");
  const [back, setBack] = useState(initial?.back ?? "");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const add = () => {
    if (!front.trim() || !back.trim()) return;
    setCards((c) => [...c, { id: newId(), front: front.trim(), back: back.trim(), createdAt: Date.now() }]);
    setFront("");
    setBack("");
    setIndex(cards.length);
    setFlipped(false);
  };

  const current = cards[Math.min(index, cards.length - 1)];
  const go = (d: number) => {
    setFlipped(false);
    setIndex((i) => (i + d + cards.length) % cards.length);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Study mode */}
      {current ? (
        <div className="flex flex-col gap-3">
          {/* Tap the card (or the Flip button) to turn it over. Faces render Markdown + math. */}
          <div className="flip h-52 w-full cursor-pointer" onClick={() => setFlipped((f) => !f)}>
            <div className={`flip-inner relative h-full w-full ${flipped ? "is-flipped" : ""}`}>
              <div className="flip-face index-card absolute inset-0 flex flex-col rounded-2xl border border-ink/10 p-4 shadow" aria-hidden={flipped}>
                <span className="text-xs font-medium text-ink-soft">Question</span>
                <div className="mt-6 overflow-y-auto text-lg text-white">
                  <Markdown content={current.front} />
                </div>
              </div>
              <div className="flip-face flip-back absolute inset-0 flex flex-col rounded-2xl border border-white/25 bg-panel p-4 shadow" aria-hidden={!flipped}>
                <span className="text-xs font-medium text-emerald-300">Answer</span>
                <div className="mt-2 overflow-y-auto text-sm text-ink">
                  <Markdown content={current.back} />
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => go(-1)} aria-label="Previous card"><ChevronLeft aria-hidden size={18} /></button>
            <button type="button" className="btn btn-chalk" onClick={() => setFlipped((f) => !f)}>
              <RefreshCw aria-hidden size={15} /> Flip ({Math.min(index, cards.length - 1) + 1}/{cards.length})
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => go(1)} aria-label="Next card"><ChevronRight aria-hidden size={18} /></button>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 self-center text-sm font-medium text-ink-soft hover:text-rose-300"
            onClick={() => {
              setCards((c) => c.filter((x) => x.id !== current.id));
              setFlipped(false);
              setIndex((i) => Math.max(0, i - 1));
            }}
          >
            <Trash2 aria-hidden size={14} /> Delete this card
          </button>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-ink/20 bg-panel/60 p-4 text-center text-ink-soft">
          No flashcards yet. Make one below, or tap <strong className="text-white">Make flashcard</strong> under any answer.
        </p>
      )}

      {/* Maker */}
      <form
        className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-panel/70 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <h3 className="text-base font-semibold text-white">New flashcard</h3>
        <label className="text-sm font-medium">
          Front (question)
          <textarea className="field mt-1" rows={2} value={front} onChange={(e) => setFront(e.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Back (answer)
          <textarea className="field mt-1" rows={3} value={back} onChange={(e) => setBack(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-pencil" disabled={!front.trim() || !back.trim()}>
          <Plus aria-hidden size={16} /> Add card
        </button>
      </form>
    </div>
  );
}
