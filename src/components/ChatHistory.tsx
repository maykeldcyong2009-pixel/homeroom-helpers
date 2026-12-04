"use client";
/**
 * The "Chats" panel: every saved conversation, newest first, with search,
 * "New chat", delete for each chat and "Delete all chats".
 */
import { MessageSquare, Search, SquarePen, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { chatGroup, type SavedChat, searchChats } from "@/lib/client/chats";

interface Props {
  open: boolean;
  onClose: () => void;
  chats: SavedChat[];
  openId: string;
  onOpen: (chat: SavedChat) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
}

export function ChatHistory({ open, onClose, chats, openId, onOpen, onNew, onDelete, onDeleteAll }: Props) {
  const [query, setQuery] = useState("");
  const [confirmAll, setConfirmAll] = useState(false);
  // The desk remounts this panel each time it opens, so "now" stays fresh.
  const [now] = useState(Date.now);
  const panel = useRef<HTMLDivElement>(null);

  // Escape closes; the page behind doesn't scroll while it's open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  const groups = useMemo(() => {
    const out: Array<{ name: string; items: SavedChat[] }> = [];
    for (const c of searchChats(chats, query)) {
      const name = chatGroup(c.updatedAt, now);
      const g = out.find((x) => x.name === name);
      if (g) g.items.push(c);
      else out.push({ name, items: [c] });
    }
    return out;
  }, [chats, query, now]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Your chats">
      <button type="button" aria-label="Close chats" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={panel}
        className="absolute inset-y-0 left-0 flex w-[min(22rem,88vw)] flex-col gap-3 border-r border-white/10 bg-[#0b0b0b]/95 p-3 shadow-2xl shadow-black backdrop-blur-xl motion-safe:animate-[slide-in_0.25s_ease-out]"
      >
        <div className="flex items-center gap-2">
          <h2 className="flex-1 px-1 text-lg font-semibold text-white">Your chats</h2>
          <button type="button" onClick={onClose} className="inline-flex size-9 items-center justify-center rounded-lg text-ink-soft hover:bg-white/10 hover:text-white" aria-label="Close">
            <X aria-hidden size={18} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNew();
            onClose();
          }}
          className="btn btn-pencil min-h-10 w-full"
        >
          <SquarePen aria-hidden size={16} /> New chat
        </button>

        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 focus-within:border-white/30">
          <Search aria-hidden size={15} className="shrink-0 text-ink-soft" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your chats"
            className="min-h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-ink-soft"
          />
        </label>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {!chats.length ? (
            <p className="px-2 py-6 text-center text-sm text-ink-soft">No saved chats yet. Your conversations show up here so you can come back to them.</p>
          ) : !groups.length ? (
            <p className="px-2 py-6 text-center text-sm text-ink-soft">No chats match that.</p>
          ) : (
            groups.map((g) => (
              <div key={g.name} className="mb-3">
                <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-ink-soft uppercase">{g.name}</p>
                <ul className="flex flex-col gap-0.5">
                  {g.items.map((c) => (
                    <li key={c.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => {
                          onOpen(c);
                          onClose();
                        }}
                        aria-current={c.id === openId || undefined}
                        className={`flex w-full items-center gap-2.5 rounded-lg py-2 pr-10 pl-2 text-left text-sm hover:bg-white/5 ${c.id === openId ? "bg-white/10 text-white" : "text-white/85"}`}
                      >
                        <MessageSquare aria-hidden size={15} className="shrink-0 text-ink-soft" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{c.title}</span>
                          <span className="block truncate text-xs text-ink-soft">{questions(c)}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(c.id)}
                        className="absolute top-1/2 right-1 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-soft hover:bg-white/10 hover:text-white sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
                        aria-label={`Delete chat: ${c.title}`}
                        title="Delete chat"
                      >
                        <Trash2 aria-hidden size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>

        {chats.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (!confirmAll) return setConfirmAll(true);
              setConfirmAll(false);
              onDeleteAll();
            }}
            onBlur={() => setConfirmAll(false)}
            className={`btn min-h-10 w-full ${confirmAll ? "bg-red-600 text-white hover:bg-red-500" : "btn-ghost"}`}
          >
            <Trash2 aria-hidden size={15} /> {confirmAll ? "Tap again to delete every chat" : "Delete all chats"}
          </button>
        )}
      </div>
    </div>
  );
}

function questions(c: SavedChat) {
  const n = c.messages.filter((m) => m.role === "user").length;
  return n === 1 ? "1 question" : `${n} questions`;
}
