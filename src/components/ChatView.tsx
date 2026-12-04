"use client";
/**
 * The study desk: pick a Helper, ask questions, get streamed answers on
 * notebook paper. Every conversation (text only) is saved in this browser, so
 * the student can go back to it from "Chats". "Clear chat" deletes the open one.
 */
import { ArrowLeftRight, ArrowUpRight, History, Image as ImageIcon, MessageSquare, Sparkles, SquarePen, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { pickDefaultHelper, useHelpers } from "@/lib/client/helpers-context";
import { CHATS_KEY, chatTitle, MAX_CHATS, OLD_DESK_KEY, OPEN_CHAT_KEY, type SavedChat, storable, upsertChat } from "@/lib/client/chats";
import { applyEvent, toApiHistory, type UiMessage } from "@/lib/client/messages";
import { useChatSettings } from "@/lib/client/settings";
import { newId, useIsClient, useStoredState } from "@/lib/client/store";
import { streamChat } from "@/lib/client/streamChat";
import { getSubject, SUBJECTS } from "@/lib/shared/subjects";
import { AnswerBody } from "./AnswerBody";
import { BusyNotice } from "./BusyNotice";
import { ChatHistory } from "./ChatHistory";
import { Composer } from "./Composer";
import { HelperAvatar, SpeedBadge, StatusBadge, VisionBadge } from "./HelperCard";
import { HelperPicker } from "./HelperPicker";
import { ScribbleLoader } from "./ScribbleLoader";
import { SettingsMenu } from "./SettingsMenu";
import { SubjectBar } from "./SubjectBar";

const HELPER_KEY = "hh:helper";
const SUBJECT_KEY = "hh:subject";

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: not a big deal */
  }
}

const NO_CHATS: SavedChat[] = [];
const reopen = (ms: UiMessage[]) => ms.map((m) => (m.status === "streaming" ? { ...m, status: "stopped" as const } : m));

/**
 * Which chat to show when the desk opens: the one left open last time, or a
 * fresh one when arriving from a subject or Helper link. Also moves the single
 * conversation older versions saved into the chat list.
 */
function openingChat(fresh: boolean): { id: string; messages: UiMessage[]; subject?: string } {
  const chats = load<SavedChat[]>(CHATS_KEY, []);
  const old = load<UiMessage[]>(OLD_DESK_KEY, []);
  if (old.length) {
    const id = newId();
    const moved: SavedChat = { id, title: chatTitle(old), subject: load(SUBJECT_KEY, ""), updatedAt: Date.now(), messages: storable(old) };
    save(CHATS_KEY, [moved, ...chats].slice(0, MAX_CHATS));
    save(OPEN_CHAT_KEY, id);
    try {
      localStorage.removeItem(OLD_DESK_KEY);
    } catch {
      /* ignore */
    }
    if (!fresh) return { id, messages: reopen(moved.messages) };
  }
  if (!fresh) {
    const last = chats.find((c) => c.id === load<string>(OPEN_CHAT_KEY, ""));
    if (last) return { id: last.id, messages: reopen(last.messages), subject: last.subject };
  }
  return { id: newId(), messages: [] };
}

interface Props {
  initialHelperId?: string;
  initialSubject?: string;
}

/** localStorage is only available in the browser, so render the desk client-side. */
export function ChatView(props: Props) {
  const isClient = useIsClient();
  if (!isClient) return <div className="p-6"><ScribbleLoader label="Loading…" /></div>;
  return <ChatDesk {...props} />;
}

function ChatDesk({ initialHelperId, initialSubject }: Props) {
  const { data, byId, markBusyLocally, refresh } = useHelpers();
  const [opening] = useState(() => openingChat(!!(initialHelperId || initialSubject)));
  const [chatId, setChatId] = useState(opening.id);
  const [chats, setChats] = useStoredState<SavedChat[]>(CHATS_KEY, NO_CHATS);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [helperId, setHelperId] = useState<string | null>(() => initialHelperId ?? load<string | null>(HELPER_KEY, null));
  const [subject, setSubject] = useState<string>(() => initialSubject ?? opening.subject ?? load(SUBJECT_KEY, ""));
  const [messages, setMessages] = useState<UiMessage[]>(opening.messages);
  const [draft, setDraft] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  /** The open chat changed and should be saved once no answer is streaming. */
  const dirty = useRef(false);
  const [settings, setSetting] = useChatSettings();
  const auto = settings.auto;
  const abortRef = useRef<AbortController | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const subjectInfo = getSubject(subject);
  // If the saved Helper is gone, quietly fall back to a good default.
  const helper =
    byId(helperId) ?? (data?.helpers.length ? pickDefaultHelper(data.helpers, { tags: subjectInfo?.preferTags }) : undefined);
  const streaming = messages.some((m) => m.status === "streaming");

  // Save the open chat (without pictures, which are big) whenever a reply
  // finishes. Picture notes are kept, so follow-up questions about a photo
  // still work later.
  const saveChat = useCallback(
    (ms: UiMessage[]) => setChats((list) => upsertChat(list, { id: chatId, title: chatTitle(ms), subject, updatedAt: Date.now(), messages: storable(ms) })),
    [chatId, subject, setChats],
  );
  useEffect(() => {
    if (streaming || !dirty.current) return;
    dirty.current = false;
    saveChat(messages);
  }, [messages, streaming, saveChat]);
  useEffect(() => save(OPEN_CHAT_KEY, chatId), [chatId]);
  useEffect(() => save(HELPER_KEY, helperId), [helperId]);
  useEffect(() => save(SUBJECT_KEY, subject), [subject]);

  // Follow the newest text unless the student scrolled up to read.
  useEffect(() => {
    const el = scrollerRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  /**
   * Stream a new answer for `history`. With Auto-pick on (and `hid` null) the
   * server chooses the Helper and tells us who it picked. A `hid` given while
   * Auto-pick is on (a "Switch to …" button) asks that Helper just this once.
   */
  const run = useCallback(
    async (history: UiMessage[], hid: string | null) => {
      const pinned = hid !== null;
      const asst: UiMessage = { id: newId(), role: "assistant", content: "", helperId: hid ?? undefined, status: "streaming" };
      dirty.current = true;
      setMessages([...history, asst]);
      stickToBottom.current = true;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const questionId = history.findLast((m) => m.role === "user")?.id;
      const requestSettings = { ...settings, auto: settings.auto && !pinned };
      let answeredBy = hid;
      await streamChat({ helperId: hid ?? "", messages: toApiHistory(history), subject, settings: requestSettings, signal: ctrl.signal }, (ev) => {
        if (ev.type === "helper") answeredBy = ev.helperId;
        setMessages((ms) =>
          ms.map((m) => {
            if (m.id === asst.id) return applyEvent(m, ev);
            // Keep picture notes on the question too, so later turns (and other Helpers) can use them.
            if (ev.type === "picture_notes" && m.id === questionId) return { ...m, pictureNotes: ev.text, pictureReaderId: ev.readerId };
            return m;
          }),
        );
        if (ev.type === "error" && ev.kind === "busy" && answeredBy) markBusyLocally(answeredBy);
        if (ev.type === "error" && ev.kind === "broken") refresh();
      });
      setMessages((ms) =>
        ms.map((m) => (m.id === asst.id && m.status === "streaming" ? { ...m, status: ctrl.signal.aborted ? "stopped" : "done" } : m)),
      );
    },
    [subject, settings, markBusyLocally, refresh],
  );

  const send = (text: string, images: string[] = []) => {
    if (!auto && !helper) {
      setPickerOpen(true);
      return;
    }
    const user: UiMessage = { id: newId(), role: "user", content: text, ...(images.length ? { images } : {}) };
    setDraft("");
    void run([...messages, user], auto ? null : helper!.id);
  };

  /** Re-ask the last question with Helper `hid` (null: let Auto-pick choose again). */
  const retry = (hid: string | null) => {
    const lastUser = messages.findLastIndex((m) => m.role === "user");
    if (lastUser === -1) return;
    if (hid) setHelperId(hid);
    void run(messages.slice(0, lastUser + 1), hid);
  };

  const stop = () => abortRef.current?.abort();

  /** Leave the open chat (saving it first if it changed) and show another one. */
  const switchTo = (id: string, ms: UiMessage[], chatSubject?: string) => {
    if (dirty.current || streaming) saveChat(messages);
    dirty.current = false;
    stop();
    setChatId(id);
    setMessages(ms);
    setDraft("");
    if (chatSubject !== undefined) setSubject(chatSubject);
    stickToBottom.current = true;
  };
  const newChat = () => switchTo(newId(), []);
  const openChat = (c: SavedChat) => c.id !== chatId && switchTo(c.id, reopen(c.messages), c.subject);
  const deleteChat = (id: string) => {
    setChats((list) => list.filter((c) => c.id !== id));
    if (id === chatId) {
      dirty.current = false;
      stop();
      setChatId(newId());
      setMessages([]);
    }
  };
  /** "Clear chat": delete the open conversation and start fresh. */
  const clearDesk = () => deleteChat(chatId);
  const deleteAll = () => {
    setChats(NO_CHATS);
    deleteChat(chatId);
  };
  const closeHistory = useCallback(() => setHistoryOpen(false), []);
  const recentChats = chats.filter((c) => c.id !== chatId).slice(0, 3);

  const starters = subjectInfo ? subjectInfo.starters : SUBJECTS.map((s) => s.starters[0]);

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-4xl flex-col gap-3 px-3 pt-3 pb-3 sm:px-5">
      {/* Helper + desk controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="btn btn-ghost h-14 shrink-0 flex-col gap-0.5 px-2.5 text-[11px] sm:flex-row sm:gap-2 sm:px-3 sm:text-sm"
          aria-label={`Your chats (${chats.length})`}
          title="Your chats"
        >
          <History aria-hidden size={17} strokeWidth={1.75} /> <span aria-hidden>Chats</span>
        </button>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-white/10 bg-panel/70 px-3 py-2 text-left backdrop-blur-md hover:border-white/25"
          aria-label={auto ? "Auto-pick is on: the best Helper answers each question. Pick a Helper instead" : helper ? `Studying with ${helper.nickname}. Switch Helper` : "Pick a Helper"}
        >
          {auto ? (
            <>
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15">
                <Sparkles size={18} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base leading-tight font-semibold text-white">Auto</span>
                <span className="mt-0.5 block truncate text-xs text-ink-soft">The best Helper answers each question</span>
              </span>
            </>
          ) : helper ? (
            <>
              <HelperAvatar helper={helper} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base leading-tight font-semibold text-white">{helper.nickname}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <StatusBadge status={helper.status} />
                  <SpeedBadge speed={helper.speed} />
                  {helper.vision && <VisionBadge />}
                </span>
              </span>
            </>
          ) : (
            <span className="text-base font-medium text-white">{data ? "Pick a Helper" : "Loading Helpers…"}</span>
          )}
          <span className="hidden shrink-0 items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-sm font-medium text-ink-soft sm:inline-flex"><ArrowLeftRight aria-hidden size={14} /> Switch</span>
        </button>
        <button type="button" onClick={newChat} className="btn btn-ghost hidden h-14 shrink-0 px-3 sm:inline-flex" disabled={!messages.length} title="Start a new chat (this one stays saved)">
          <SquarePen aria-hidden size={17} strokeWidth={1.75} /> New chat
        </button>
        <button type="button" onClick={clearDesk} className="btn btn-ghost h-14 shrink-0 px-3" disabled={!messages.length} title="Delete this chat">
          <Trash2 aria-hidden size={17} strokeWidth={1.75} /> <span className="hidden sm:inline">Clear chat</span>
          <span className="sr-only sm:hidden">Clear chat</span>
        </button>
        <SettingsMenu settings={settings} onChange={setSetting} />
      </div>

      <SubjectBar value={subject} onChange={setSubject} />

      {/* Conversation */}
      <div
        ref={scrollerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
        className="notebook min-h-0 flex-1 overflow-y-auto rounded-2xl border border-ink/10 p-4 sm:p-6"
        aria-label="Conversation"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col gap-4 py-2">
            {auto ? (
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15">
                  <Sparkles size={24} strokeWidth={1.5} />
                </span>
                <div>
                  <p className="text-2xl font-semibold tracking-tight text-white">Ask anything.</p>
                  <p className="text-ink-soft">Auto-pick sends each question to the Helper that&apos;s best at it.</p>
                </div>
              </div>
            ) : helper && (
              <div className="flex items-center gap-3">
                <HelperAvatar helper={helper} size="lg" />
                <div>
                  <p className="text-2xl font-semibold tracking-tight text-white">Hi! I&apos;m {helper.nickname}.</p>
                  <p className="text-ink-soft">{helper.specialty}</p>
                </div>
              </div>
            )}
            <p className="text-sm font-medium text-ink-soft">
              {subjectInfo ? `${subjectInfo.name}: try one of these` : "Try one of these"}
            </p>
            <div className="flex flex-col gap-2">
              {starters.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="group flex min-h-11 items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-left text-sm hover:border-white/25 hover:bg-white/10"
                  onClick={() => (s.endsWith(": ") ? setDraft(s) : send(s))}
                >
                  {s}
                  <ArrowUpRight aria-hidden size={16} className="shrink-0 text-ink-soft group-hover:text-white" />
                </button>
              ))}
            </div>
            {recentChats.length > 0 && (
              <>
                <p className="mt-2 text-sm font-medium text-ink-soft">Pick up where you left off</p>
                <div className="flex flex-col gap-2">
                  {recentChats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openChat(c)}
                      className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-left text-sm hover:border-white/25 hover:bg-white/10"
                    >
                      <MessageSquare aria-hidden size={15} className="shrink-0 text-ink-soft" />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    </button>
                  ))}
                  {chats.length > recentChats.length + 1 && (
                    <button type="button" onClick={() => setHistoryOpen(true)} className="w-fit px-1 text-sm text-ink-soft underline-offset-4 hover:text-white hover:underline">
                      See all {chats.length} chats
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <ol className="flex flex-col gap-6">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <li key={m.id} className="user-bubble ml-auto max-w-[88%] rounded-2xl rounded-br-md px-4 py-3 text-white">
                  
                  {m.images?.length ? (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {m.images.map((src, j) => (
                        // eslint-disable-next-line @next/next/no-img-element -- local data URL
                        <img key={j} src={src} alt={`Picture ${j + 1} you sent`} className="max-h-40 max-w-full rounded-md border border-ink/10" />
                      ))}
                    </div>
                  ) : m.pictureCount ? (
                    <p className="mb-1 flex items-center gap-1.5 text-sm text-ink-soft"><ImageIcon aria-hidden size={14} /> {m.pictureCount === 1 ? "1 picture" : `${m.pictureCount} pictures`}</p>
                  ) : null}
                  {m.content && <p className="whitespace-pre-wrap">{m.content}</p>}
                </li>
              ) : (
                <li key={m.id} className="flex flex-col gap-2">
                  <AssistantLabel helperId={m.helperId} picking={m.status === "streaming"} />
                  {m.error && !m.content ? null : <AnswerBody message={m} question={messages[i - 1]?.content} />}
                  {m.error && (
                    <BusyNotice
                      error={m.error}
                      onSwitch={retry}
                      onPickOther={() => setPickerOpen(true)}
                      onRetry={auto ? () => retry(null) : helper ? () => retry(helper.id) : undefined}
                    />
                  )}
                </li>
              ),
            )}
          </ol>
        )}
      </div>

      <Composer
        value={draft}
        onChange={setDraft}
        onSend={send}
        onStop={stop}
        busy={streaming}
        canSee={auto || !!helper?.vision}
        placeholder={auto ? "Ask anything…" : helper ? `Ask ${helper.nickname} anything…` : "Pick a Helper to start"}
      />
      <p className="-mt-1 text-center text-xs text-ink-soft">Helpers can make mistakes. Double-check important facts.</p>

      <ChatHistory
        key={historyOpen ? "open" : "closed"}
        open={historyOpen}
        onClose={closeHistory}
        chats={chats}
        openId={chatId}
        onOpen={openChat}
        onNew={newChat}
        onDelete={deleteChat}
        onDeleteAll={deleteAll}
      />

      <HelperPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(h) => {
          // Choosing a Helper yourself turns Auto-pick off.
          setHelperId(h.id);
          if (auto) setSetting("auto", false);
        }}
        selectedIds={!auto && helper ? [helper.id] : []}
        actionLabel="Study with me"
      />
    </div>
  );
}

function AssistantLabel({ helperId, picking }: { helperId?: string; picking?: boolean }) {
  const { byId } = useHelpers();
  const h = byId(helperId);
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-white">
      {h ? <HelperAvatar helper={h} size="sm" /> : !helperId && <Sparkles aria-hidden size={16} className="text-ink-soft" />}
      {h?.nickname ?? (!helperId && picking ? "Picking a Helper…" : "Helper")}
    </p>
  );
}
