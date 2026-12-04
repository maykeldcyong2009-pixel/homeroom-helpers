"use client";
/**
 * Study Kit state: notebook entries and flashcards (both in localStorage),
 * plus whether the Study Kit drawer is open and which tab is showing.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { newId, useStoredState } from "./store";

export interface NotebookEntry {
  id: string;
  title: string;
  content: string;
  helper: string;
  emoji: string;
  savedAt: number;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  createdAt: number;
}

const NO_NOTES: NotebookEntry[] = [];
const NO_CARDS: Flashcard[] = [];

export const useNotebook = () => useStoredState<NotebookEntry[]>("hh:notebook", NO_NOTES);
export const useFlashcards = () => useStoredState<Flashcard[]>("hh:flashcards", NO_CARDS);

export type StudyTab = "timer" | "cards" | "notebook";

interface StudyKitState {
  open: boolean;
  tab: StudyTab;
  openKit: (tab?: StudyTab) => void;
  closeKit: () => void;
  /** Pre-filled flashcard for the flashcard maker (new id = new draft). */
  draft: { id: string; front: string; back: string } | null;
  setDraft: (d: { front: string; back: string } | null) => void;
  saveToNotebook: (e: Omit<NotebookEntry, "id" | "savedAt">) => void;
}

const Ctx = createContext<StudyKitState | null>(null);

export function StudyKitProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<StudyTab>("timer");
  const [draft, setDraftState] = useState<{ id: string; front: string; back: string } | null>(null);
  const setDraft = useCallback(
    (d: { front: string; back: string } | null) => setDraftState(d && { ...d, id: newId() }),
    [],
  );
  const [, setNotes] = useNotebook();

  const openKit = useCallback((t?: StudyTab) => {
    if (t) setTab(t);
    setOpen(true);
  }, []);
  const closeKit = useCallback(() => setOpen(false), []);
  const saveToNotebook = useCallback(
    (e: Omit<NotebookEntry, "id" | "savedAt">) =>
      setNotes((notes) => [{ ...e, id: newId(), savedAt: Date.now() }, ...notes].slice(0, 200)),
    [setNotes],
  );

  const value = useMemo(
    () => ({ open, tab, openKit, closeKit, draft, setDraft, saveToNotebook }),
    [open, tab, openKit, closeKit, draft, setDraft, saveToNotebook],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudyKit(): StudyKitState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStudyKit must be used inside <StudyKitProvider>");
  return ctx;
}
