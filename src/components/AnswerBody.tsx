"use client";
/**
 * The body of a Helper's answer: scribble loader while waiting, collapsible
 * scratch work, the Markdown answer, and action buttons when finished.
 */
import { BookmarkPlus, Brain, Eye, Layers, Square } from "lucide-react";
import { useHelpers } from "@/lib/client/helpers-context";
import { answerParts, type UiMessage } from "@/lib/client/messages";
import { useStudyKit } from "@/lib/client/study";
import { CopyButton } from "./CopyButton";
import { Markdown } from "./Markdown";
import { ScribbleLoader } from "./ScribbleLoader";

interface Props {
  message: UiMessage;
  /** The student's question (used for notebook titles and flashcards). */
  question?: string;
}

export function AnswerBody({ message, question }: Props) {
  const { byId } = useHelpers();
  const { saveToNotebook, setDraft, openKit } = useStudyKit();
  const helper = byId(message.helperId);
  const { answer, thinking } = answerParts(message);
  const streaming = message.status === "streaming";
  const name = helper?.nickname ?? "Your Helper";

  const reader = byId(message.pictureReaderId);

  return (
    <div className="flex flex-col gap-3">
      {message.pictureNotes && (
        <details className="rounded-xl border border-dashed border-sky-400/30 bg-sky-400/10 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-sky-200">
            <Eye aria-hidden size={15} className="mr-1.5 inline -translate-y-px" />Picture notes{reader ? ` by ${reader.nickname}` : ""}
          </summary>
          <div className="mt-2 max-h-80 overflow-y-auto">
            <Markdown content={message.pictureNotes} />
          </div>
        </details>
      )}

      {thinking && (
        <details className="rounded-xl border border-dashed border-chalk/30 bg-panel/60 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-white">
            <Brain aria-hidden size={15} className="mr-1.5 inline -translate-y-px" />Scratch work {streaming && !answer ? "(thinking…)" : ""}
          </summary>
          <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-ink-soft">{thinking}</p>
        </details>
      )}

      {answer ? <Markdown content={answer} /> : null}

      {streaming && !answer && (
        <ScribbleLoader
          label={message.statusText ?? (thinking ? `${name} is thinking…` : message.pictureNotes ? `${name} is reading the notes…` : `${name} is writing…`)}
          small
        />
      )}

      {message.status === "stopped" && <p className="flex items-center gap-1.5 text-sm text-ink-soft"><Square aria-hidden size={13} /> Stopped.</p>}

      {!streaming && answer && (
        <div className="flex flex-wrap gap-2 pt-1">
          <CopyButton text={answer} label="Copy" />
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-medium hover:bg-white/10"
            onClick={() => {
              saveToNotebook({
                title: (question || "Saved answer").slice(0, 120),
                content: answer,
                helper: name,
                emoji: "",
              });
              openKit("notebook");
            }}
          >
            <BookmarkPlus aria-hidden size={15} /> Save to notebook
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-medium hover:bg-white/10"
            onClick={() => {
              setDraft({ front: (question ?? "").slice(0, 300), back: answer.slice(0, 600) });
              openKit("cards");
            }}
          >
            <Layers aria-hidden size={15} /> Make flashcard
          </button>
        </div>
      )}
    </div>
  );
}
