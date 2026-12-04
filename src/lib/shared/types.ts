/**
 * Types shared by the server (API routes) and the browser.
 * Nothing in here may reference API keys or provider secrets.
 */

export type ProviderId = "nvidia" | "openrouter" | "gemini" | "workersai" | "groq" | "cerebras";

/** Filter tags shown on the home page. */
export type HelperTag = "fast" | "smart" | "vision" | "coding";

/** "free" = ready to chat, "busy" = recently rate-limited (on a break). */
export type HelperStatus = "free" | "busy";

/** A Helper as the browser sees it. Real model IDs never leave the server. */
export interface HelperDTO {
  /** Opaque, URL-safe id (e.g. "principal-nemo" or "h-3k9x2a"). */
  id: string;
  provider: ProviderId;
  nickname: string;
  /** Friendly version of the underlying model's name (e.g. "Llama 3.3 70B"). */
  realName: string;
  emoji: string;
  specialty: string;
  speed: "fast" | "slow";
  vision: boolean;
  tags: HelperTag[];
  classroom: string;
  featured: boolean;
  status: HelperStatus;
  /** Epoch ms when a busy Helper should be back. */
  busyUntil?: number;
}

export interface ClassroomDTO {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
}

export interface ProviderSummary {
  id: ProviderId;
  name: string;
  /** True when the key is set and the model list loaded. */
  ready: boolean;
  /** Friendly note for the teacher when not ready. */
  note?: string;
  helperCount: number;
}

export interface HelpersResponse {
  classrooms: ClassroomDTO[];
  helpers: HelperDTO[];
  providers: ProviderSummary[];
  updatedAt: number;
}

/** Most pictures a student can attach to one question. */
export const MAX_IMAGES = 4;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Pictures as data: URLs (user messages only). */
  images?: string[];
  /**
   * What a picture-reading Helper wrote down about this message's pictures.
   * Lets Helpers that can't see images (and later turns) still use them.
   */
  pictureNotes?: string;
}

/** Chat options from the settings panel. Missing or invalid fields count as false. */
export interface ChatSettings {
  /** All Helpers work together: two more Helpers draft, the lead combines. */
  team: boolean;
  /** Short answers that use fewer tokens. */
  saver: boolean;
  /** The server picks the best Helper for each question (helperId is ignored). */
  auto: boolean;
}

export interface ChatRequestBody {
  helperId: string;
  messages: ChatMessage[];
  subject?: string;
  settings?: Partial<ChatSettings>;
}

export type ChatErrorKind = "busy" | "broken" | "bad_request" | "too_fast" | "server";

/** One line of the NDJSON stream returned by POST /api/chat. */
export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "thinking"; text: string }
  /** The Helper answering this question (sent when the server chose it, e.g. Auto-pick). */
  | { type: "helper"; helperId: string }
  /** Short progress note, e.g. "Reading your picture…". */
  | { type: "status"; text: string }
  /** Notes about the student's pictures, written by `readerId` for a Helper that can't see. */
  | { type: "picture_notes"; text: string; readerId: string }
  | {
      type: "error";
      kind: ChatErrorKind;
      message: string;
      /** Helper ids we suggest switching to (best first). */
      suggestions: string[];
    }
  | { type: "done" };
