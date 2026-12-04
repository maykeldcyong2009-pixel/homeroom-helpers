/** Chat message shape used by the browser (richer than what the API needs). */
import type { ChatErrorKind, ChatMessage, StreamEvent } from "@/lib/shared/types";
import { splitThinking } from "./text";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Scratch work streamed separately by thinking models. */
  thinking?: string;
  /** Pictures (data: URLs) the student attached. Not saved to localStorage. */
  images?: string[];
  /**
   * Notes about the pictures written by a picture-reading Helper (kept on the
   * student's message for later turns, and on the answer for display).
   */
  pictureNotes?: string;
  /** The Helper that read the pictures. */
  pictureReaderId?: string;
  /** How many pictures were attached (kept after reload, when the pictures themselves aren't). */
  pictureCount?: number;
  /** Live progress text ("Reading your picture…"). */
  statusText?: string;
  /** Which Helper wrote this answer. */
  helperId?: string;
  status?: "streaming" | "done" | "stopped" | "error";
  error?: { kind: ChatErrorKind; message: string; suggestions: string[] };
}

/** Apply one streamed event to an assistant message. */
export function applyEvent(m: UiMessage, e: StreamEvent): UiMessage {
  switch (e.type) {
    case "delta":
      return { ...m, statusText: undefined, content: m.content + e.text };
    case "status":
      return { ...m, statusText: e.text };
    case "picture_notes":
      return { ...m, statusText: undefined, pictureNotes: e.text, pictureReaderId: e.readerId };
    case "thinking":
      return { ...m, thinking: (m.thinking ?? "") + e.text };
    case "error":
      return { ...m, status: "error", error: { kind: e.kind, message: e.message, suggestions: e.suggestions } };
    case "helper":
      return { ...m, helperId: e.helperId };
    case "done":
      return { ...m, status: "done", statusText: undefined };
    default:
      return m; // newer event types this page doesn't know yet
  }
}

/** Conversation -> API payload (drops failed answers and inline scratch work). */
export function toApiHistory(messages: UiMessage[]): ChatMessage[] {
  const kept = messages.filter((m) => m.role === "user" || (m.status !== "error" && m.content.trim()));
  // Only the newest pictures are sent (the server ignores older ones; they live on as picture notes).
  let newest = -1;
  kept.forEach((m, i) => {
    if (m.role === "user" && m.images?.length) newest = i;
  });
  return kept
    .map((m, i) => ({
      role: m.role,
      content: m.role === "assistant" ? splitThinking(m.content).answer.trim() : m.content,
      ...(m.role === "user" && m.images?.length && i === newest ? { images: m.images } : {}),
      ...(m.role === "user" && m.pictureNotes ? { pictureNotes: m.pictureNotes } : {}),
    }));
}

/** The answer text (without <think> scratch work) and all scratch work. */
export function answerParts(m: UiMessage): { answer: string; thinking: string } {
  const { thinking, answer } = splitThinking(m.content);
  return { answer, thinking: [m.thinking ?? "", thinking].filter(Boolean).join("\n\n") };
}
