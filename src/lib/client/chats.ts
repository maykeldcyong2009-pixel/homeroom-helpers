/**
 * Saved chats: every conversation on the study desk is kept in this browser
 * (text only, no pictures) so the student can go back to it later.
 */
import type { UiMessage } from "./messages";

export interface SavedChat {
  id: string;
  title: string;
  subject: string;
  updatedAt: number;
  messages: UiMessage[];
}

export const CHATS_KEY = "hh:chats";
export const OPEN_CHAT_KEY = "hh:chat:open";
/** The single conversation older versions of the site saved. */
export const OLD_DESK_KEY = "hh:desk";
/** Oldest chats are dropped past this many, so storage never fills up. */
export const MAX_CHATS = 80;

/** A short name for a chat: the start of its first question. */
export function chatTitle(messages: UiMessage[]): string {
  const first = messages.find((m) => m.role === "user");
  if (!first) return "New chat";
  const text = first.content.replace(/\s+/g, " ").trim();
  if (!text) return first.images?.length || first.pictureCount ? "Question about a picture" : "New chat";
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

/** What gets stored: no pictures (too big), no live status text, nothing left "streaming". */
export function storable(messages: UiMessage[]): UiMessage[] {
  return messages.map((m) => ({
    ...m,
    images: undefined,
    pictureCount: m.images?.length || m.pictureCount,
    statusText: undefined,
    status: m.status === "streaming" ? "stopped" : m.status,
  }));
}

/** Add or update a chat, newest first. A chat with no messages is removed. */
export function upsertChat(list: SavedChat[], chat: SavedChat): SavedChat[] {
  const rest = list.filter((c) => c.id !== chat.id);
  if (!chat.messages.length) return rest;
  return [chat, ...rest].slice(0, MAX_CHATS);
}

/** Chats whose title or text includes every word of `query`. */
export function searchChats(list: SavedChat[], query: string): SavedChat[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((c) => {
    const text = `${c.title} ${c.messages.map((m) => m.content).join(" ")}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** "Today", "Yesterday", "Last 7 days" or "Older", for grouping the list. */
export function chatGroup(at: number, now = Date.now()): string {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const start = day.getTime();
  if (at >= start) return "Today";
  if (at >= start - 86_400_000) return "Yesterday";
  if (at >= start - 6 * 86_400_000) return "Last 7 days";
  return "Older";
}
