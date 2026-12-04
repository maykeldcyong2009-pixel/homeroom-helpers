"use client";
/**
 * Compare mode: ask up to 3 Helpers the same question and read their answers
 * side by side (swipeable columns on phones).
 */
import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { useHelpers } from "@/lib/client/helpers-context";
import { applyEvent, type UiMessage } from "@/lib/client/messages";
import { useChatSettings } from "@/lib/client/settings";
import { newId, useIsClient, useStoredState } from "@/lib/client/store";
import { streamChat } from "@/lib/client/streamChat";
import type { HelperDTO } from "@/lib/shared/types";
import { AnswerBody } from "./AnswerBody";
import { BusyNotice } from "./BusyNotice";
import { Composer } from "./Composer";
import { HelperAvatar, SpeedBadge, StatusBadge } from "./HelperCard";
import { HelperPicker } from "./HelperPicker";
import { ScribbleLoader } from "./ScribbleLoader";
import { SubjectBar } from "./SubjectBar";

const MAX = 3;

/** Up to 3 free, featured Helpers from different classrooms. */
function defaultTrio(helpers: HelperDTO[]): string[] {
  const picks: HelperDTO[] = [];
  for (const h of helpers) {
    if (picks.length >= MAX) break;
    if (h.status === "free" && h.featured && !picks.some((p) => p.classroom === h.classroom)) picks.push(h);
  }
  for (const h of helpers) {
    if (picks.length >= MAX) break;
    if (h.status === "free" && !picks.includes(h)) picks.push(h);
  }
  return picks.map((h) => h.id);
}

export function CompareView() {
  const isClient = useIsClient();
  if (!isClient) return <div className="p-6"><ScribbleLoader label="Loading…" /></div>;
  return <CompareDesk />;
}

function CompareDesk() {
  const { data, byId, markBusyLocally, refresh } = useHelpers();
  // Compare asks specific Helpers side by side, so only Token saver applies here.
  const [{ saver }] = useChatSettings();
  const [saved, setSaved] = useStoredState<string[] | null>("hh:compare", null);
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  const [question, setQuestion] = useState<{ text: string; images: string[] } | null>(null);
  const [answers, setAnswers] = useState<Record<number, UiMessage>>({});
  const [pickerFor, setPickerFor] = useState<number | "add" | null>(null);
  const controllers = useRef<Record<number, AbortController>>({});

  // Saved picks that still exist; before the first pick, a sensible default trio.
  const ids = saved ? saved.filter((id) => byId(id)) : data ? defaultTrio(data.helpers) : [];
  const helpers = ids.map((id) => byId(id)).filter((h): h is HelperDTO => !!h);
  const streaming = Object.values(answers).some((a) => a.status === "streaming");
  const allCanSee = helpers.length > 0 && helpers.every((h) => h.vision);

  /** Ask Helper `hid` (in column `slot`) the current question. */
  const ask = async (slot: number, hid: string, q: { text: string; images: string[] }) => {
    controllers.current[slot]?.abort();
    const ctrl = new AbortController();
    controllers.current[slot] = ctrl;
    const msg: UiMessage = { id: newId(), role: "assistant", content: "", helperId: hid, status: "streaming" };
    setAnswers((a) => ({ ...a, [slot]: msg }));
    await streamChat(
      {
        helperId: hid,
        messages: [{ role: "user", content: q.text, ...(q.images.length ? { images: q.images } : {}) }],
        subject,
        settings: { auto: false, team: false, saver },
        signal: ctrl.signal,
      },
      (ev) => {
        setAnswers((a) => (a[slot]?.id === msg.id ? { ...a, [slot]: applyEvent(a[slot], ev) } : a));
        if (ev.type === "error" && ev.kind === "busy") markBusyLocally(hid);
        if (ev.type === "error" && ev.kind === "broken") refresh();
      },
    );
    setAnswers((a) =>
      a[slot]?.id === msg.id && a[slot].status === "streaming"
        ? { ...a, [slot]: { ...a[slot], status: ctrl.signal.aborted ? "stopped" : "done" } }
        : a,
    );
  };

  const send = (text: string, images: string[] = []) => {
    if (!helpers.length) return setPickerFor("add");
    const q = { text, images };
    setQuestion(q);
    setDraft("");
    setAnswers({});
    helpers.forEach((h, slot) => void ask(slot, h.id, q));
  };

  const setIds = (next: string[]) => setSaved(next.slice(0, MAX));

  /** Swap the Helper in one column (and re-ask if a question is on the board). */
  const replace = (slot: number, hid: string) => {
    const next = [...ids];
    next[slot] = hid;
    setIds(next);
    if (question) void ask(slot, hid, question);
  };

  const remove = (slot: number) => {
    controllers.current[slot]?.abort();
    setIds(ids.filter((_, i) => i !== slot));
    // Shift answers left so they stay under the right Helper.
    setAnswers((a) => {
      const out: Record<number, UiMessage> = {};
      ids.forEach((_, i) => {
        if (i < slot && a[i]) out[i] = a[i];
        if (i > slot && a[i]) out[i - 1] = a[i];
      });
      return out;
    });
  };

  const stopAll = () => Object.values(controllers.current).forEach((c) => c.abort());

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-4 sm:px-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Compare Helpers</h1>
        <p className="text-ink-soft">Ask up to 3 Helpers the same question and see who explains it best.</p>
      </header>

      {/* Chosen Helpers */}
      <div className="flex flex-wrap items-center gap-2" aria-label="Helpers being compared">
        {helpers.map((h, slot) => (
          <span key={h.id} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pr-1 pl-1.5">
            <HelperAvatar helper={h} size="sm" />
            <span className="text-sm font-medium text-white">{h.nickname}</span>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-rose-500/20"
              aria-label={`Remove ${h.nickname}`}
              onClick={() => remove(slot)}
            >
              <X aria-hidden size={16} />
            </button>
          </span>
        ))}
        {helpers.length < MAX && (
          <button type="button" className="btn btn-ghost rounded-full" onClick={() => setPickerFor("add")}>
            <Plus aria-hidden size={16} /> Add Helper ({helpers.length}/{MAX})
          </button>
        )}
      </div>

      <SubjectBar value={subject} onChange={setSubject} />

      <Composer
        value={draft}
        onChange={setDraft}
        onSend={send}
        onStop={stopAll}
        busy={streaming}
        canSee={allCanSee}
        placeholder="One question for all your Helpers…"
      />

      {question && (
        <div className="user-bubble rounded-2xl px-4 py-3 text-white">
          <p className="text-xs font-medium text-ink-soft">Your question</p>
          {question.images.length > 0 && (
            <div className="my-2 flex flex-wrap gap-2">
              {question.images.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- local data URL
                <img key={i} src={src} alt={`Picture ${i + 1} you sent`} className="max-h-32 rounded-md border border-ink/10" />
              ))}
            </div>
          )}
          <p className="whitespace-pre-wrap">{question.text || "What do you see in this picture?"}</p>
          {question.images.length > 0 && !helpers.every((h) => h.vision) && (
            <p className="mt-1 text-sm font-normal text-white/75">
              Helpers that can&apos;t see pictures got notes on them from a picture-reading Helper.
            </p>
          )}
        </div>
      )}

      {/* Answer columns: swipe on phones, side by side on bigger screens */}
      <div className="-mx-3 flex snap-x snap-mandatory gap-4 overflow-x-auto px-3 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        {helpers.map((h, slot) => {
          const a = answers[slot];
          return (
            <section
              key={`${slot}-${h.id}`}
              aria-label={`${h.nickname}'s answer`}
              className="notebook flex min-h-64 w-[85%] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-ink/10 p-4 md:w-auto"
            >
              <div className="flex items-center gap-2">
                <HelperAvatar helper={h} size="sm" />
                <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-white">{h.nickname}</h2>
                <StatusBadge status={h.status} />
                <SpeedBadge speed={h.speed} />
              </div>
              {!a && <p className="text-ink-soft">Waiting for your question…</p>}
              {a && !(a.error && !a.content) && <AnswerBody message={a} question={question?.text} />}
              {a?.error && (
                <BusyNotice
                  error={a.error}
                  onSwitch={(hid) => replace(slot, hid)}
                  onPickOther={() => setPickerFor(slot)}
                  onRetry={question ? () => void ask(slot, h.id, question) : undefined}
                />
              )}
            </section>
          );
        })}
        {helpers.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink/20 bg-panel/60 p-6 text-ink-soft md:col-span-3">
            Add up to three Helpers to compare.
          </p>
        )}
      </div>

      <HelperPicker
        open={pickerFor !== null}
        multi={pickerFor === "add"}
        title={pickerFor === "add" ? `Pick up to ${MAX} Helpers` : "Pick a replacement"}
        onClose={() => setPickerFor(null)}
        selectedIds={ids}
        actionLabel="Pick"
        isDisabled={(h) => pickerFor === "add" && !ids.includes(h.id) && ids.length >= MAX}
        onPick={(h) => {
          if (typeof pickerFor === "number") return replace(pickerFor, h.id);
          // Toggle in multi-pick mode.
          setIds(ids.includes(h.id) ? ids.filter((x) => x !== h.id) : [...ids, h.id]);
        }}
      />
    </div>
  );
}
