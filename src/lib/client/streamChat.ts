"use client";
/** Calls POST /api/chat and hands each streamed event to `onEvent`. */
import type { ChatMessage, ChatSettings, StreamEvent } from "@/lib/shared/types";

export async function streamChat(
  args: { helperId: string; messages: ChatMessage[]; subject?: string; settings?: ChatSettings; signal?: AbortSignal },
  onEvent: (e: StreamEvent) => void,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ helperId: args.helperId, messages: args.messages, subject: args.subject, settings: args.settings }),
      signal: args.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    onEvent({ type: "error", kind: "server", message: "Couldn't reach Homeroom Helpers. Check your internet and try again.", suggestions: [] });
    return;
  }

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    onEvent({ type: "error", kind: "server", message: data.error ?? "Something went wrong. Please try again.", suggestions: [] });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        try {
          onEvent(JSON.parse(line) as StreamEvent);
        } catch {
          /* ignore partial/garbled line */
        }
      }
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    onEvent({ type: "error", kind: "server", message: "The connection dropped. Please try again.", suggestions: [] });
  }
}
