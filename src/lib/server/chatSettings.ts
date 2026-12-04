/** The settings panel's options, as the chat API reads them. */
import type { ChatSettings } from "@/lib/shared/types";

/** Old clients send no settings: everything off. */
export const NO_SETTINGS: ChatSettings = Object.freeze({ team: false, saver: false, auto: false });

/** Keep only real booleans; anything else (strings, numbers, extra keys) counts as off. */
export function parseSettings(raw: unknown): ChatSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...NO_SETTINGS };
  const r = raw as Record<string, unknown>;
  return { team: r.team === true, saver: r.saver === true, auto: r.auto === true };
}

/** Token saver: a share of the normal reply limit. */
export const SAVER_TOKEN_SHARE = 0.4;

export const SAVER_PROMPT = "Answer as briefly as possible while staying correct. No filler, no repetition.";

/** Max output tokens for one provider call. */
export function replyTokens(normal: number, settings: ChatSettings): number {
  return settings.saver ? Math.max(256, Math.round(normal * SAVER_TOKEN_SHARE)) : normal;
}

/** Add the Token saver instruction to a system prompt when it's on. */
export function withSaver(system: string, settings: ChatSettings): string {
  return settings.saver ? `${system}\n${SAVER_PROMPT}` : system;
}
