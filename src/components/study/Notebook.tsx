"use client";
/** "Save to notebook" list: answers students kept, stored in localStorage. */
import { ChevronDown, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNotebook } from "@/lib/client/study";
import { CopyButton } from "../CopyButton";
import { Markdown } from "../Markdown";

export function Notebook() {
  const [notes, setNotes] = useNotebook();
  const [openId, setOpenId] = useState<string | null>(null);

  if (notes.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-ink/20 bg-panel/60 p-4 text-center text-ink-soft">
        Your notebook is empty. Tap <strong className="text-white">Save to notebook</strong> under any answer to keep it here.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {notes.map((n) => {
        const open = openId === n.id;
        return (
          <li key={n.id} className="rounded-2xl border border-ink/10 bg-panel/70">
            <button
              type="button"
              className="flex min-h-14 w-full items-start gap-2 p-3 text-left"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : n.id)}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-medium text-white">{n.title}</span>
                <span className="block text-xs text-ink-soft">
                  {n.helper} · {new Date(n.savedAt).toLocaleDateString()}
                </span>
              </span>
              <ChevronDown aria-hidden size={18} className={`mt-0.5 shrink-0 text-ink-soft transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="border-t border-white/10 p-3">
                <Markdown content={n.content} />
                <div className="mt-3 flex gap-2">
                  <CopyButton text={n.content} />
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-medium text-ink-soft hover:text-rose-300"
                    onClick={() => setNotes((list) => list.filter((x) => x.id !== n.id))}
                  >
                    <Trash2 aria-hidden size={15} /> Remove
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
