/**
 * Guesses for auto-discovered models: a friendly name, emoji, speed, tags and
 * specialty, all from the model id. Anything here can be overridden per
 * Helper in helpers.json.
 */
import type { HelperTag } from "@/lib/shared/types";
import type { ModelInfo } from "./providers";

/** Model families, used for emojis and for "similar Helper" suggestions. */
const FAMILIES: Array<[string, RegExp, string]> = [
  ["nemotron", /nemotron/, "🟢"],
  ["deepseek", /deepseek/, "🐋"],
  ["gemini", /gemini/, "✨"],
  ["gemma", /gemma/, "💎"],
  ["qwen", /qwen|qwq/, "🐉"],
  ["llama", /llama/, "🦙"],
  ["mistral", /mistral|mixtral|codestral|devstral|magistral|ministral/, "🌬️"],
  ["phi", /\bphi/, "🔬"],
  ["glm", /glm/, "🧩"],
  ["kimi", /kimi|moonshot/, "🌙"],
  ["gpt-oss", /gpt-oss/, "📘"],
  ["granite", /granite/, "🪨"],
  ["hermes", /hermes/, "🪽"],
  ["minimax", /minimax/, "🎛️"],
];

const FALLBACK_EMOJIS = ["📚", "✏️", "📐", "🧪", "🖍️", "📎", "🗂️", "🧮", "🌍", "🎨"];

export function familyOf(modelId: string): string {
  const id = modelId.toLowerCase();
  return FAMILIES.find(([, re]) => re.test(id))?.[0] ?? "other";
}

function hashString(s: string): number {
  // FNV-1a: tiny, stable hash used for ids and fallback emoji picks.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function stableId(provider: string, modelId: string): string {
  return "h-" + hashString(`${provider}:${modelId}`).toString(36);
}

export function guessEmoji(modelId: string): string {
  const id = modelId.toLowerCase();
  const fam = FAMILIES.find(([, re]) => re.test(id));
  return fam ? fam[2] : FALLBACK_EMOJIS[hashString(id) % FALLBACK_EMOJIS.length];
}

const tokensOf = (id: string) => id.toLowerCase().split(/[\/\-_.:\s]+/).filter(Boolean);

/** Total and active parameter counts in billions, e.g. "30b-a3b" -> {30, 3}. */
function paramSizes(id: string): { total?: number; active?: number } {
  const lower = id.toLowerCase();
  const total = lower.match(/(?:^|[^a-z0-9])(\d+(?:\.\d+)?)b(?![a-z])/);
  const active = lower.match(/(?:^|[^a-z0-9])a(\d+(?:\.\d+)?)b(?![a-z])/);
  return { total: total ? Number(total[1]) : undefined, active: active ? Number(active[1]) : undefined };
}

export function guessVision(model: ModelInfo): boolean {
  if (model.vision !== undefined) return model.vision;
  const toks = tokensOf(model.id);
  return toks.some(
    (t) =>
      t === "vision" || t === "vl" || t === "vlm" || t.endsWith("vl") || t === "multimodal" ||
      t === "omni" || t.startsWith("llava") || t === "neva" || t === "vila" || t === "nvlm" ||
      t === "paligemma" || t === "kosmos" || t === "fuyu",
  );
}

export function guessSpeed(modelId: string): "fast" | "slow" {
  const toks = tokensOf(modelId);
  if (toks.some((t) => ["flash", "lite", "lightning", "mini", "nano", "small", "tiny", "instant", "turbo", "fast", "air"].includes(t))) {
    return "fast";
  }
  if (toks.some((t) => ["ultra", "pro", "large", "max", "r1", "thinking", "reasoning"].includes(t))) return "slow";
  const { total, active } = paramSizes(modelId);
  const size = active ?? total;
  if (size !== undefined) return size <= 15 ? "fast" : "slow";
  return "slow";
}

export function guessTags(model: ModelInfo, vision: boolean, speed: "fast" | "slow"): HelperTag[] {
  const id = model.id.toLowerCase();
  const toks = tokensOf(id);
  const tags = new Set<HelperTag>();
  if (speed === "fast") tags.add("fast");
  if (vision) tags.add("vision");
  if (/code|coder|codestral|devstral|starcoder|swe/.test(id)) tags.add("coding");
  const { total } = paramSizes(id);
  if (
    model.thinks ||
    toks.some((t) => ["ultra", "pro", "r1", "reasoning", "thinking", "think", "max", "large", "qwq", "magistral"].includes(t)) ||
    (total !== undefined && total >= 100)
  ) {
    tags.add("smart");
  }
  return [...tags];
}

export function guessSpecialty(tags: HelperTag[]): string {
  if (tags.includes("coding")) return "Coding help and debugging.";
  if (tags.includes("vision") && tags.includes("smart")) return "Reads pictures and thinks things through.";
  if (tags.includes("vision")) return "Can look at photos of your work.";
  if (tags.includes("smart")) return "Deep thinking for tough questions.";
  if (tags.includes("fast")) return "Quick answers for quick questions.";
  return "An all-round study buddy.";
}

/**
 * Remove the standalone word "AI" (and similar) from any text we show,
 * because the site calls everything a "Helper".
 */
export function scrubVisible(text: string): string {
  return text
    .replace(/\bA\.I\.|\bAIs?\b|\bAi\b/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.:;!?])/g, "$1")
    .trim();
}

const UPPER_TOKENS = new Set(["vl", "vlm", "gpt", "oss", "glm", "r1", "it", "moe", "qwq"]);

/** "deepseek-ai/deepseek-r1-distill-qwen-7b" -> "DeepSeek R1 Distill Qwen 7B" */
export function prettyName(model: ModelInfo): string {
  if (model.name) {
    // OpenRouter: "DeepSeek: R1 (free)" -> "R1"; keep vendor if the rest is too short.
    let name = model.name.replace(/\(free\)/i, "").trim();
    const colon = name.indexOf(":");
    if (colon > 0) {
      const vendor = name.slice(0, colon).trim();
      const rest = name.slice(colon + 1).trim();
      name = rest.toLowerCase().includes(vendor.toLowerCase().split(/\s/)[0]) || rest.length > 12 ? rest : `${vendor} ${rest}`;
    }
    return scrubVisible(name);
  }
  const base = model.id.split("/").pop() ?? model.id;
  const words = base
    .replace(/:free$/, "")
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => {
      const lw = w.toLowerCase();
      if (UPPER_TOKENS.has(lw)) return lw.toUpperCase();
      if (/^\d+(\.\d+)?[bm]$/i.test(w)) return w.toUpperCase();
      if (/^a\d+(\.\d+)?b$/i.test(w)) return w.toUpperCase();
      if (lw === "deepseek") return "DeepSeek";
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  return scrubVisible(words.join(" "));
}
