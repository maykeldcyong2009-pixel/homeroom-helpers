/**
 * Loads helpers.json (the admin config) from the project root.
 * The file is re-read whenever it changes on disk, so admins can rename,
 * reorder or hide Helpers without restarting the server.
 */
import fs from "node:fs";
import path from "node:path";
import type { HelperTag, ProviderId } from "@/lib/shared/types";
import bundledConfig from "../../../helpers.json";

export interface HelperEntry {
  provider: ProviderId;
  /** Exact model id (also matches "<org>/<model>" when no org is given). */
  model?: string;
  /** Fallback glob(s) if the exact id isn't in the provider's list. */
  match?: string | string[];
  nickname?: string;
  /** Friendly model name shown under the nickname (defaults to a cleaned-up model name). */
  realName?: string;
  emoji?: string;
  specialty?: string;
  speed?: "fast" | "slow";
  vision?: boolean;
  tags?: HelperTag[];
  classroom?: string;
  featured?: boolean;
  hidden?: boolean;
  /** Show even if not in the provider's model list (e.g. "openrouter/free"). */
  assumeAvailable?: boolean;
  /** "provider:glob" patterns tried first when this Helper is busy. */
  backups?: string[];
  /** Extra personality text added to the system prompt. */
  persona?: string;
}

export type ProbeMode = "none" | "featured" | "all";

export interface AppConfig {
  settings: {
    refreshMinutes: number;
    busyCooldownSeconds: number;
    hiddenAfterErrorMinutes: number;
    maxReplyTokens: number;
    requestsPerMinutePerVisitor: number;
    probeOnStartup: Partial<Record<ProviderId, ProbeMode>>;
    autoDiscover: Partial<Record<ProviderId, boolean>>;
    rateLimitScope: Partial<Record<ProviderId, "provider" | "model">>;
  };
  classrooms: Array<{ id: string; name: string; emoji: string; blurb: string }>;
  classroomRules: Array<{ provider: ProviderId; match?: string | string[]; classroom: string }>;
  hide: string[];
  helpers: HelperEntry[];
}

const DEFAULTS: AppConfig = {
  settings: {
    refreshMinutes: 60,
    busyCooldownSeconds: 60,
    hiddenAfterErrorMinutes: 30,
    maxReplyTokens: 4096,
    requestsPerMinutePerVisitor: 20,
    probeOnStartup: { nvidia: "featured", gemini: "featured", openrouter: "none", workersai: "none", groq: "featured", cerebras: "featured" },
    autoDiscover: { nvidia: true, openrouter: true, gemini: true },
    rateLimitScope: { nvidia: "provider", openrouter: "model", gemini: "model" },
  },
  classrooms: [
    { id: "nvidia", name: "NVIDIA", emoji: "🟩", blurb: "" },
    { id: "deepseek", name: "DeepSeek", emoji: "🐋", blurb: "" },
    { id: "gemini", name: "Gemini", emoji: "🌻", blurb: "" },
    { id: "more", name: "More Helpers", emoji: "🎒", blurb: "" },
  ],
  classroomRules: [],
  hide: [],
  helpers: [],
};

/** Fill in defaults for anything missing from a parsed helpers.json. */
function normalize(raw: Partial<AppConfig>): AppConfig {
  return {
    settings: { ...DEFAULTS.settings, ...(raw.settings ?? {}) },
    classrooms: raw.classrooms?.length ? raw.classrooms : DEFAULTS.classrooms,
    classroomRules: raw.classroomRules ?? [],
    hide: raw.hide ?? [],
    helpers: (raw.helpers ?? []).filter((h) => h && h.provider),
  };
}

// helpers.json is bundled into the build. That's the copy used on Cloudflare
// Workers, which have no file system: edit the file and redeploy.
const BUNDLED = normalize(bundledConfig as Partial<AppConfig>);

// On a normal Node server we also re-read the file from disk whenever it
// changes, so edits apply without a rebuild or restart.
const CONFIG_PATH = process.env.HELPERS_CONFIG_PATH || path.join(process.cwd(), "helpers.json");
let cached: { mtimeMs: number; config: AppConfig } | null = null;

export function getConfig(): AppConfig {
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(/*turbopackIgnore: true*/ CONFIG_PATH).mtimeMs;
  } catch {
    // No file system (Workers) or no file on disk: use the bundled copy.
    return BUNDLED;
  }
  if (cached && cached.mtimeMs === mtimeMs) return cached.config;

  try {
    const config = normalize(JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ CONFIG_PATH, "utf8")));
    cached = { mtimeMs, config };
    return config;
  } catch (e) {
    // A typo in helpers.json shouldn't take the site down: keep the last good copy.
    console.error("[helpers.json] could not be parsed, using last good config:", e);
    return cached?.config ?? BUNDLED;
  }
}

/** Simple glob: "*" = any characters, case-insensitive, whole string. */
export function globMatch(pattern: string, value: string): boolean {
  const re = new RegExp(
    "^" + pattern.toLowerCase().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$",
  );
  return re.test(value.toLowerCase());
}

/** Match "provider:glob" against a provider + model id. */
export function providerGlobMatch(spec: string, provider: ProviderId, modelId: string): boolean {
  const i = spec.indexOf(":");
  if (i === -1) return globMatch(spec, modelId);
  const p = spec.slice(0, i);
  const glob = spec.slice(i + 1);
  return (p === "*" || p === provider) && globMatch(glob, modelId);
}

export const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
