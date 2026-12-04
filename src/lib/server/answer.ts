/**
 * Produces one answer as a stream of events, following the chat settings:
 *
 *  - Auto-pick: choose the lead Helper for the question (autoPick.ts).
 *  - Team mode: the lead and two more Helpers draft answers in parallel; the
 *    lead then combines the drafts into one answer, which is streamed.
 *  - Token saver: a "be brief" instruction and a lower token limit on every call.
 *
 * Everything the outside world provides comes in through `deps`, so tests can
 * swap in fake providers.
 */
import type { ChatErrorKind, ChatMessage, ChatSettings, ProviderId, StreamEvent } from "@/lib/shared/types";
import { CATEGORY_LABEL, classifyQuestion, rankForCategory } from "./autoPick";
import { replyTokens, withSaver } from "./chatSettings";
import { buildSystemPrompt } from "./prompts";
import { ProviderError, type ProviderAdapter } from "./providers/types";
import type { ServerHelper } from "./registry";
import { suggestSimilar } from "./similar";

/** Friendly copy for each failure type (no technical words for students). */
export const ERROR_MESSAGES: Record<ChatErrorKind, string> = {
  busy: "This Helper is on a break, try another!",
  broken: "This Helper isn't answering right now, so we sent them to the nurse's office. Try another!",
  bad_request: "Hmm, that one confused this Helper. Try a shorter question or a smaller picture.",
  too_fast: "Whoa, speedy! Take a breath and try again in a minute.",
  server: "Something went wrong on our side. Please try again.",
};

/** How long each Team mode draft may take. */
export const DRAFT_TIMEOUT_MS = 25_000;
/** Extra Helpers asked in Team mode (besides the lead). */
const TEAMMATES = 2;
const MAX_DRAFT_CHARS = 6000;
/** Auto-pick: how many next-best Helpers may take over when the first fails. */
const AUTO_FALLBACKS = 2;

export interface AnswerDeps {
  providers: Record<ProviderId, Pick<ProviderAdapter, "streamChat" | "isConfigured">>;
  readPictures: (images: string[], question: string, signal?: AbortSignal) => Promise<{ notes: string; reader: { id: string } } | null>;
  recordFailure: (h: ServerHelper, e: unknown) => void;
  markHealthy: (provider: ProviderId, modelId: string) => void;
  /** Fresh Helper list (used for suggestions after a failure). */
  getHelpers: () => Promise<ServerHelper[]>;
  draftTimeoutMs?: number;
}

export interface AnswerInput {
  /** The Helper the student chose (ignored when Auto-pick is on). */
  helperId: string;
  helpers: ServerHelper[];
  messages: ChatMessage[];
  subject?: string;
  settings: ChatSettings;
  /** Normal max output tokens (Token saver lowers it). */
  maxTokens: number;
  signal: AbortSignal;
}

/** Put picture notes into the text for Helpers that will not see the pictures themselves. */
export function foldPictureNotes(messages: ChatMessage[], helperCanSee: boolean): ChatMessage[] {
  return messages.map((m) => {
    const keepImages = helperCanSee && !!m.images?.length;
    const out: ChatMessage = { role: m.role, content: m.content };
    if (keepImages) out.images = m.images;
    if (m.pictureNotes && !keepImages) {
      out.content += `\n\n---\nNotes about the picture(s) I attached, written by a classmate who can see them:\n${m.pictureNotes}`;
    } else if (m.images?.length && !keepImages) {
      out.content += "\n\n(I attached a picture, but it couldn't be read right now.)";
    }
    return out;
  });
}

/** "A", "A and B", "A, B and C". */
export const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/**
 * Two teammates for `lead`, from `candidates` (best first). Each pass relaxes
 * one wish, so we get the most different team available:
 *  1. a provider not used yet, a different model family, and a fast Helper
 *     (slow giants rarely finish a draft in time);
 *  2. a new provider and a different model family;
 *  3. a different model family (the same model on another host adds little);
 *  4. anyone left.
 * New providers also mean one provider's rate limit can't sink the whole team.
 */
export function pickTeammates(lead: ServerHelper, candidates: ServerHelper[], count = TEAMMATES): ServerHelper[] {
  const pool = candidates.filter((h) => h.status === "free" && h.id !== lead.id && h.modelId !== "openrouter/free");
  const chosen: ServerHelper[] = [];
  const team = () => [lead, ...chosen];
  const newProvider = (h: ServerHelper) => !team().some((t) => t.provider === h.provider);
  const newFamily = (h: ServerHelper) => h.family === "other" || !team().some((t) => t.family === h.family);
  const passes: Array<(h: ServerHelper) => boolean> = [
    (h) => newProvider(h) && newFamily(h) && h.speed === "fast",
    (h) => newProvider(h) && newFamily(h),
    (h) => newFamily(h),
    () => true,
  ];
  for (const ok of passes) {
    for (const h of pool) {
      if (chosen.length >= count) return chosen;
      if (!chosen.includes(h) && ok(h)) chosen.push(h);
    }
  }
  return chosen;
}

/** The final user turn for the lead, with the drafts to combine. */
export function mergeMessages(messages: ChatMessage[], drafts: string[]): ChatMessage[] {
  const out = messages.map((m) => ({ ...m }));
  const last = out[out.length - 1];
  const list = drafts.map((d, i) => `### Draft ${i + 1}\n${d}`).join("\n\n");
  last.content = [
    last.content,
    "---",
    `Here are ${drafts.length} draft answers to my question, written by other study helpers:`,
    list,
    "---",
    "Combine these drafts into the single best answer to my question. Fix any mistakes, keep the clearest explanation, and answer me directly. Don't mention the drafts or the other helpers.",
  ].join("\n\n");
  return out;
}

const stripThink = (s: string) => s.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

function errorKind(e: unknown): ChatErrorKind {
  if (!(e instanceof ProviderError)) return "server";
  return e.kind === "rate_limit" ? "busy" : e.kind === "bad_request" ? "bad_request" : "broken";
}

export async function* answer(input: AnswerInput, deps: AnswerDeps): AsyncGenerator<StreamEvent> {
  const { helpers, settings, signal } = input;
  const messages = input.messages;
  const last = messages[messages.length - 1];
  const hasImages = !!last.images?.length;

  /* ---- 1. Who leads? ---------------------------------------------- */
  let lead: ServerHelper | undefined;
  let ranked: ServerHelper[] = [];
  if (settings.auto) {
    const { category } = await classifyQuestion(last.content, {
      subject: input.subject,
      hasImages,
      workersai: deps.providers.workersai,
      signal,
    });
    ranked = rankForCategory(category, helpers);
    lead = ranked[0];
    if (!lead) {
      yield { type: "error", kind: "broken", message: "No Helpers are free right now. Try again in a minute!", suggestions: [] };
      return;
    }
    yield { type: "helper", helperId: lead.id };
    yield { type: "thinking", text: `Picked ${lead.nickname} for ${CATEGORY_LABEL[category]}.\n\n` };
  } else {
    lead = helpers.find((h) => h.id === input.helperId);
    if (!lead) {
      yield { type: "error", kind: "broken", message: ERROR_MESSAGES.broken, suggestions: suggestSimilar(undefined, helpers) };
      return;
    }
    if (lead.status === "busy") {
      yield { type: "error", kind: "busy", message: ERROR_MESSAGES.busy, suggestions: suggestSimilar(lead, helpers) };
      return;
    }
  }

  /* ---- 2. Team mode: pick teammates --------------------------------- */
  let team: ServerHelper[] = [];
  if (settings.team) {
    const candidates = settings.auto
      ? [...ranked.slice(1), ...suggestSimilar(lead, helpers, { limit: 50 }).map((id) => helpers.find((h) => h.id === id)!)]
      : suggestSimilar(lead, helpers, { limit: 50 }).map((id) => helpers.find((h) => h.id === id)!);
    team = pickTeammates(lead, candidates.filter(Boolean));
  }
  const everyone = [lead, ...team];

  /* ---- 3. Pictures: notes for anyone who can't see them ------------ */
  if (hasImages && !last.pictureNotes && everyone.some((h) => !h.vision)) {
    yield { type: "status", text: last.images!.length > 1 ? "Reading your pictures…" : "Reading your picture…" };
    const read = await deps.readPictures(last.images!, last.content, signal);
    if (read) {
      last.pictureNotes = read.notes;
      yield { type: "picture_notes", text: read.notes, readerId: read.reader.id };
    }
  }
  const hasNotes = messages.some((m) => m.images?.length || m.pictureNotes);
  const systemFor = (h: ServerHelper) =>
    withSaver(buildSystemPrompt(h, input.subject, { usesPictureNotes: !h.vision && hasNotes }), settings);
  const maxTokens = replyTokens(input.maxTokens, settings);

  /* ---- 4. Team mode: drafts in parallel ----------------------------- */
  let toStream = { helper: lead, messages: foldPictureNotes(messages, lead.vision) };
  let backupDraft: { helper: ServerHelper; text: string } | undefined;
  if (team.length) {
    yield { type: "thinking", text: `Asking ${joinNames(everyone.map((h) => h.nickname))}…\n\n` };
    yield { type: "status", text: `${everyone.length} Helpers are working on this together…` };
    const timeoutMs = deps.draftTimeoutMs ?? DRAFT_TIMEOUT_MS;
    const drafts = await Promise.all(
      everyone.map(async (h) => {
        const timeout = AbortSignal.timeout(timeoutMs);
        try {
          let text = "";
          for await (const chunk of deps.providers[h.provider].streamChat({
            model: h.modelId,
            messages: foldPictureNotes(messages, h.vision),
            system: systemFor(h),
            maxTokens,
            signal: AbortSignal.any([signal, timeout]),
          })) {
            if (chunk.type === "delta") text += chunk.text;
          }
          text = stripThink(text).slice(0, MAX_DRAFT_CHARS);
          if (text) deps.markHealthy(h.provider, h.modelId);
          return text ? { helper: h, text } : null;
        } catch (e) {
          // A slow draft is just dropped; real errors also mark the Helper busy/broken.
          if (!signal.aborted && !timeout.aborted) deps.recordFailure(h, e);
          return null;
        }
      }),
    );
    if (signal.aborted) return;
    const ok = drafts.filter((d): d is { helper: ServerHelper; text: string } => !!d);
    const extras = ok.filter((d) => d.helper.id !== lead.id);
    if (extras.length === 0) {
      // Nobody else could help: a normal single-Helper answer.
      yield { type: "thinking", text: `The other Helpers couldn't join in, so ${lead.nickname} is answering alone.\n\n` };
      const own = ok.find((d) => d.helper.id === lead.id);
      if (own) {
        // The lead's draft already is that answer: send it instead of asking again.
        for (const piece of own.text.match(/[\s\S]{1,400}/g) ?? []) yield { type: "delta", text: piece };
        yield { type: "done" };
        return;
      }
    } else {
      yield {
        type: "thinking",
        text: `${ok.length} drafts in (from ${joinNames(ok.map((d) => d.helper.nickname))}). ${lead.nickname} is combining them.\n\n`,
      };
      toStream = { helper: lead, messages: mergeMessages(toStream.messages, ok.map((d) => d.text)) };
      backupDraft = extras[0];
    }
  }

  /* ---- 5. Stream the answer (single, or the combined one) --------- */
  // Auto-pick: if the chosen Helper fails before writing anything, the next
  // ones on the category's list take over (up to AUTO_FALLBACKS of them).
  const fallbacks = settings.auto && !team.length ? ranked.slice(1, 1 + AUTO_FALLBACKS) : [];
  let h = toStream.helper;
  let turn = toStream.messages;
  for (;;) {
    let gotText = false;
    try {
      for await (const chunk of deps.providers[h.provider].streamChat({
        model: h.modelId,
        messages: turn,
        system: systemFor(h),
        maxTokens,
        signal,
      })) {
        if (!gotText) {
          gotText = true;
          deps.markHealthy(h.provider, h.modelId);
        }
        yield chunk;
      }
      yield { type: "done" };
      return;
    } catch (e) {
      if (signal.aborted) return; // student pressed Stop
      console.warn(`[chat] ${h.provider}:${h.modelId} failed:`, e instanceof Error ? e.message : e);
      deps.recordFailure(h, e);
      if (!gotText && backupDraft) {
        // The lead couldn't combine the drafts: hand over a teammate's draft instead.
        yield { type: "helper", helperId: backupDraft.helper.id };
        yield { type: "thinking", text: `${h.nickname} couldn't finish, so here is ${backupDraft.helper.nickname}'s answer.\n\n` };
        yield { type: "delta", text: backupDraft.text };
        yield { type: "done" };
        return;
      }
      const kind = errorKind(e);
      const next = !gotText && kind !== "bad_request" ? fallbacks.shift() : undefined;
      if (next) {
        yield { type: "helper", helperId: next.id };
        yield { type: "thinking", text: `${h.nickname} couldn't answer, so ${next.nickname} is taking over.\n\n` };
        if (hasImages && !last.pictureNotes && !next.vision) {
          const read = await deps.readPictures(last.images!, last.content, signal);
          if (read) {
            last.pictureNotes = read.notes;
            yield { type: "picture_notes", text: read.notes, readerId: read.reader.id };
          }
        }
        h = next;
        turn = foldPictureNotes(messages, next.vision);
        continue;
      }
      // Re-read statuses so we never suggest something that's also busy.
      const fresh = await deps.getHelpers();
      yield { type: "error", kind, message: ERROR_MESSAGES[kind], suggestions: kind === "bad_request" ? [] : suggestSimilar(h, fresh) };
      return;
    }
  }
}
