import assert from "node:assert/strict";
import { test } from "node:test";
import { chatGroup, chatTitle, MAX_CHATS, type SavedChat, searchChats, storable, upsertChat } from "../src/lib/client/chats";
import type { UiMessage } from "../src/lib/client/messages";

const q = (content: string, extra: Partial<UiMessage> = {}): UiMessage => ({ id: content, role: "user", content, ...extra });
const a = (content: string, extra: Partial<UiMessage> = {}): UiMessage => ({ id: `a-${content}`, role: "assistant", content, ...extra });
const chat = (id: string, messages: UiMessage[], updatedAt = 1): SavedChat => ({ id, title: chatTitle(messages), subject: "", updatedAt, messages });

test("chat titles come from the first question", () => {
  assert.equal(chatTitle([]), "New chat");
  assert.equal(chatTitle([q("  What is   photosynthesis? "), a("It is…")]), "What is photosynthesis?");
  assert.equal(chatTitle([q("", { pictureCount: 1 })]), "Question about a picture");
  const long = chatTitle([q("x".repeat(100))]);
  assert.ok(long.length <= 60 && long.endsWith("…"));
});

test("saved chats drop pictures and never stay streaming", () => {
  const [m] = storable([q("look", { images: ["data:image/png;base64,AAA"], statusText: "Reading…" })]);
  assert.equal(m.images, undefined);
  assert.equal(m.pictureCount, 1);
  assert.equal(m.statusText, undefined);
  assert.equal(storable([a("half", { status: "streaming" })])[0].status, "stopped");
});

test("upsert keeps newest first, removes empty chats and caps the list", () => {
  let list = [chat("1", [q("one")]), chat("2", [q("two")])];
  list = upsertChat(list, chat("2", [q("two"), a("ans")], 5));
  assert.deepEqual(list.map((c) => c.id), ["2", "1"]);
  assert.deepEqual(upsertChat(list, chat("2", [])).map((c) => c.id), ["1"]);
  let many: SavedChat[] = [];
  for (let i = 0; i < MAX_CHATS + 5; i++) many = upsertChat(many, chat(String(i), [q(`q${i}`)]));
  assert.equal(many.length, MAX_CHATS);
  assert.equal(many[0].id, String(MAX_CHATS + 4));
});

test("search looks at titles and every message", () => {
  const list = [chat("1", [q("fractions help"), a("Find a common denominator")]), chat("2", [q("Civil war causes")])];
  assert.deepEqual(searchChats(list, "denominator").map((c) => c.id), ["1"]);
  assert.deepEqual(searchChats(list, "CIVIL causes").map((c) => c.id), ["2"]);
  assert.equal(searchChats(list, "  ").length, 2);
});

test("chats are grouped by day", () => {
  const now = new Date(2026, 11, 4, 15, 0).getTime();
  assert.equal(chatGroup(new Date(2026, 11, 4, 8, 0).getTime(), now), "Today");
  assert.equal(chatGroup(new Date(2026, 11, 3, 23, 0).getTime(), now), "Yesterday");
  assert.equal(chatGroup(new Date(2026, 11, 1).getTime(), now), "Last 7 days");
  assert.equal(chatGroup(new Date(2026, 9, 1).getTime(), now), "Older");
});
