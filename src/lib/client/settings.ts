"use client";
/** The chat settings (gear panel), saved in localStorage so they survive a reload. */
import type { ChatSettings } from "@/lib/shared/types";
import { useStoredState } from "./store";

export const SETTINGS_KEY = "hh:settings";

/** Auto-pick starts on; Team mode and Token saver start off. */
export const DEFAULT_SETTINGS: ChatSettings = Object.freeze({ auto: true, team: false, saver: false });

/** Current settings (missing or broken fields fall back to the defaults) and a setter for one toggle. */
export function useChatSettings(): [ChatSettings, (key: keyof ChatSettings, value: boolean) => void] {
  const [stored, setStored] = useStoredState<Partial<ChatSettings> | null>(SETTINGS_KEY, null);
  const settings: ChatSettings = {
    auto: typeof stored?.auto === "boolean" ? stored.auto : DEFAULT_SETTINGS.auto,
    team: typeof stored?.team === "boolean" ? stored.team : DEFAULT_SETTINGS.team,
    saver: typeof stored?.saver === "boolean" ? stored.saver : DEFAULT_SETTINGS.saver,
  };
  const set = (key: keyof ChatSettings, value: boolean) =>
    setStored((prev) => ({ ...DEFAULT_SETTINGS, ...(prev && typeof prev === "object" ? prev : {}), [key]: value }));
  return [settings, set];
}
