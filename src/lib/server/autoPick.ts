/**
 * Auto-pick: choose the best Helper for each question.
 *
 * 1. Sort the question into a category with simple keyword rules (plus the
 *    subject the student picked).
 * 2. Only when the rules aren't sure, ask a small, cheap model on Workers AI.
 * 3. Walk that category's ranked list (AUTO_ROUTES) and take the first Helper
 *    that is working right now. Busy or broken ones are skipped.
 */
import type { ProviderAdapter } from "./providers/types";
import type { ServerHelper } from "./registry";

export const CATEGORIES = ["math", "code", "writing", "science", "history", "quick", "pictures", "general"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Friendly words for "Picked Sage for …". */
export const CATEGORY_LABEL: Record<Category, string> = {
  math: "math",
  code: "code",
  writing: "writing",
  science: "science",
  history: "history",
  quick: "a quick question",
  pictures: "your pictures",
  general: "this question",
};

/**
 * Who answers what, best first (Helper ids are the slugged nicknames from
 * helpers.json). Edit freely: ids that don't exist are skipped.
 *
 *  - math / science: reasoning models (Qwen3 "Sage", gpt-oss "Atlas"/"Bolt"/"Rocket", DeepSeek R1).
 *  - code: coder models (Qwen2.5 Coder "Byte", Mistral "Coach Code"), then strong generalists.
 *  - writing / history: long-context, fluent models (Gemini, Gemma 4), then DeepSeek.
 *  - quick: the fastest hosts (Cerebras, Groq), then small fast models.
 *  - pictures: models that see images themselves.
 */
export const AUTO_ROUTES: Record<Category, string[]> = {
  math: ["sage", "atlas", "bolt", "rocket", "dr-reasoning", "principal-nemo", "professor-deep", "mr-gemini"],
  code: ["byte", "coach-code", "bolt", "atlas", "professor-glimmer", "professor-deep"],
  writing: ["mr-gemini", "gemma", "gemma-the-tutor", "professor-deep", "atlas"],
  science: ["atlas", "sage", "bolt", "mr-gemini", "professor-deep", "principal-nemo"],
  history: ["mr-gemini", "gemma", "professor-deep", "atlas", "bolt"],
  quick: ["rocket", "bolt", "quick-quiz-quinn", "lightning-lenny", "gemma", "scout"],
  pictures: ["scout", "gemma", "mr-gemini", "ms-super-vision", "quill-the-qwen"],
  general: ["gemma", "mr-gemini", "bolt", "professor-deep", "atlas"],
};

/** Tags used to find a stand-in when nobody on a category's list is free. */
const FALLBACK_TAGS: Record<Category, string[]> = {
  math: ["smart"], code: ["coding", "smart"], writing: ["smart"], science: ["smart"],
  history: ["smart"], quick: ["fast"], pictures: ["vision"], general: [],
};

/** Small, cheap Workers AI model used only when the keyword rules aren't sure. */
export const CLASSIFIER_MODEL = "@cf/ibm-granite/granite-4.0-h-micro";
const CLASSIFIER_TIMEOUT_MS = 5000;

/* ------------------------------------------------------------------ */
/* Keyword rules                                                       */
/* ------------------------------------------------------------------ */

type Rule = { re: RegExp; weight: number };
const RULES: Partial<Record<Category, Rule[]>> = {
  math: [
    { re: /\b(solve|equations?|integrals?|derivatives?|calculus|algebra|geometry|fractions?|percent(age)?|probability|theorem|polynomials?|factori[sz]e|simplify|slope|matrix|matrices|trig(onometry)?|sine|cosine|logarithms?|quadratic|arithmetic|multiply|divide|square root|exponents?|inequalit(y|ies)|perimeter|area of|volume of|mean|median|statistics)\b/gi, weight: 2 },
    { re: /\d\s*[-+*/^=×÷]\s*\(?\d|\b\d*[a-z]\s*[+\-*/^=]\s*\d|\$[^$]+\$|\\frac|\\sqrt/gi, weight: 2 },
  ],
  code: [
    { re: /\b(code|coding|program(ming)?|python|javascript|typescript|java|c\+\+|c#|html|css|sql|rust|golang|kotlin|swift|compile[rs]?|syntax|debug(ging)?|recursion|algorithm|stack trace|exception|null pointer|git|regex|api|json|react|node\.?js|scratch)\b/gi, weight: 2 },
    { re: /```|\bdef \w+\(|\bfunction\s*\w*\(|console\.log|print\(|=>|#include|\bpublic static\b|\bimport \w+/g, weight: 3 },
    { re: /\b(function|variable|loop|array|bug|error|class|method|string)\b/gi, weight: 1 },
  ],
  writing: [
    { re: /\b(essays?|thesis|outline|proofread|grammar|poems?|story|stories|paragraphs?|introduction|conclusion|cover letter|persuasive|narrative|argumentative|topic sentence|rewrite|reword|paraphrase|book report|haiku|sonnet|punctuation|spelling)\b/gi, weight: 2 },
    { re: /\b(write|writing|edit|summar(y|ize|ise)|feedback)\b/gi, weight: 1 },
  ],
  science: [
    { re: /\b(physics|chemistry|biology|atoms?|molecules?|cells?|photosynthesis|force|energy|velocity|acceleration|gravity|chemical|reactions?|elements?|periodic table|dna|genes?|evolution|ecosystems?|newton|electrons?|protons?|experiment|hypothesis|mitosis|meiosis|planets?|climate|weather|volcano(es)?|earthquakes?|bacteria|virus(es)?|organisms?)\b/gi, weight: 2 },
  ],
  history: [
    { re: /\b(history|historical|war|revolution|empire|presidents?|centur(y|ies)|ancient|civil rights|constitution|treaty|dynasty|medieval|colonial|colonies|world war|declaration|independence|pharaohs?|romans?|greeks?|renaissance|cold war|holocaust|slavery|government|democracy|geography)\b/gi, weight: 2 },
  ],
};

const QUICK_START = /^(what|who|when|where|which)\s+(is|was|are|were|does|did)\b|^(define|how many|how much|how far|how old|how tall|translate|spell)\b/i;
const QUICK_WORDS = /\b(capital of|definition of|meaning of|synonyms? (for|of)|antonyms? (for|of)|stand for|how do you spell)\b/i;

/** The subject the student picked counts as a strong hint. */
const SUBJECT_CATEGORY: Record<string, Category> = {
  math: "math", writing: "writing", science: "science", history: "history", coding: "code",
};
const SUBJECT_WEIGHT = 2;

export interface RuleResult {
  category: Category;
  /** False when the rules can't tell (no clear winner): ask the classifier model. */
  sure: boolean;
  scores: Partial<Record<Category, number>>;
}

/** Sort a question into a category with keyword rules only. */
export function classifyByRules(text: string, subject?: string, hasImages = false): RuleResult {
  const scores: Partial<Record<Category, number>> = {};
  const add = (c: Category, n: number) => (scores[c] = (scores[c] ?? 0) + n);

  for (const [cat, rules] of Object.entries(RULES) as Array<[Category, Rule[]]>) {
    for (const { re, weight } of rules) {
      // Each different keyword counts once (so "loop loop loop" isn't 3x).
      const hits = new Set([...text.matchAll(re)].map((m) => m[0].toLowerCase()));
      if (hits.size) add(cat, Math.min(hits.size, 3) * weight);
    }
  }
  const subjectCat = subject ? SUBJECT_CATEGORY[subject] : undefined;
  if (subjectCat) add(subjectCat, SUBJECT_WEIGHT);

  // Long pasted text without code is usually writing to look at.
  if (text.length > 900 && !(scores.code && scores.code >= 3)) add("writing", 2);

  const ranked = (Object.entries(scores) as Array<[Category, number]>).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  const short = text.trim().length <= 90;

  // A short "what is / who was / define" question with no strong topic: a quick fact.
  if (short && (QUICK_START.test(text.trim()) || QUICK_WORDS.test(text)) && (!best || best[1] < 4)) {
    return { category: "quick", sure: true, scores };
  }
  if (!best) {
    return { category: hasImages ? "pictures" : "general", sure: hasImages && !text.trim(), scores };
  }
  const margin = best[1] - (second?.[1] ?? 0);
  return { category: best[0], sure: best[1] >= 2 && margin >= 2, scores };
}

/** Ask a small model for the category. Returns undefined if it can't be reached or answers oddly. */
export async function classifyWithModel(
  text: string,
  workersai: Pick<ProviderAdapter, "isConfigured" | "streamChat"> | undefined,
  signal?: AbortSignal,
): Promise<Category | undefined> {
  if (!workersai?.isConfigured()) return undefined;
  const timeout = AbortSignal.timeout(CLASSIFIER_TIMEOUT_MS);
  let out = "";
  try {
    for await (const chunk of workersai.streamChat({
      model: CLASSIFIER_MODEL,
      maxTokens: 6,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      system:
        "Sort the student's question into exactly one category: math, code, writing, science, history, quick, general. " +
        "quick = a short fact or definition. Reply with the category word only.",
      messages: [{ role: "user", content: text.slice(0, 1500) || "(a picture)" }],
    })) {
      if (chunk.type === "delta") out += chunk.text;
      if (out.length > 40) break;
    }
  } catch {
    return undefined;
  }
  const word = out.toLowerCase().match(/[a-z]+/g)?.find((w) => (CATEGORIES as readonly string[]).includes(w));
  return word as Category | undefined;
}

/** Rules first, the classifier model only when the rules aren't sure. */
export async function classifyQuestion(
  text: string,
  opts: { subject?: string; hasImages?: boolean; workersai?: Pick<ProviderAdapter, "isConfigured" | "streamChat">; signal?: AbortSignal },
): Promise<{ category: Category; by: "rules" | "model" }> {
  const rules = classifyByRules(text, opts.subject, opts.hasImages);
  if (rules.sure) return { category: rules.category, by: "rules" };
  const model = await classifyWithModel(text, opts.workersai, opts.signal);
  if (model && model !== "general") return { category: model, by: "model" };
  return { category: rules.category, by: "rules" };
}

/* ------------------------------------------------------------------ */
/* Picking Helpers                                                     */
/* ------------------------------------------------------------------ */

const working = (h: ServerHelper) => h.status === "free";
/** Never auto-pick the "random free model" Helper: its answers vary too much. */
const autoPickable = (h: ServerHelper) => working(h) && h.modelId !== "openrouter/free";

/**
 * Working Helpers for a category, best first: its AUTO_ROUTES list, then
 * stand-ins with matching tags (featured first), then any featured Helper.
 * Busy Helpers are skipped; broken ones are already removed from `helpers`.
 */
export function rankForCategory(category: Category, helpers: ServerHelper[]): ServerHelper[] {
  const byId = new Map(helpers.map((h) => [h.id, h]));
  const out: ServerHelper[] = [];
  const seen = new Set<string>();
  const push = (h: ServerHelper | undefined) => {
    if (h && autoPickable(h) && !seen.has(h.id)) {
      seen.add(h.id);
      out.push(h);
    }
  };
  for (const id of AUTO_ROUTES[category]) push(byId.get(id));
  const tags = FALLBACK_TAGS[category];
  const pool = [...helpers].sort((a, b) => Number(b.featured) - Number(a.featured));
  if (tags.length) for (const h of pool) if (h.tags.some((t) => tags.includes(t))) push(h);
  for (const h of pool) if (h.featured) push(h);
  return out;
}
