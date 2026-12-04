/**
 * Settings validation, Team mode (incl. fallbacks), Token saver and Auto-pick
 * routing, run against fake providers (no network).
 *
 *   npm test
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answer, type AnswerDeps } from "@/lib/server/answer";
import { classifyByRules, classifyQuestion, rankForCategory } from "@/lib/server/autoPick";
import { parseSettings, replyTokens, SAVER_PROMPT, withSaver } from "@/lib/server/chatSettings";
import { ProviderError, type StreamChatOptions } from "@/lib/server/providers/types";
import type { ServerHelper } from "@/lib/server/registry";
import type { ChatSettings, ProviderId, StreamEvent } from "@/lib/shared/types";

/* ---------------- fixtures ---------------- */

function helper(id: string, provider: ProviderId, extra: Partial<ServerHelper> = {}): ServerHelper {
  return {
    id, provider, modelId: `${provider}/${id}-model`, nickname: id[0].toUpperCase() + id.slice(1), realName: id,
    emoji: "", specialty: "Helps.", speed: "fast", vision: false, tags: [], classroom: provider, featured: true,
    status: "free", family: id, backups: [], configOrder: 0, ...extra,
  };
}

const HELPERS = (): ServerHelper[] => [
  helper("atlas", "workersai", { tags: ["smart"] }),
  helper("sage", "workersai", { tags: ["smart"] }),
  helper("byte", "workersai", { tags: ["coding"] }),
  helper("gemma", "workersai", { vision: true, tags: ["vision"] }),
  helper("scout", "workersai", { vision: true, tags: ["vision"] }),
  helper("bolt", "groq", { tags: ["fast", "smart"] }),
  helper("rocket", "cerebras", { tags: ["fast", "smart"] }),
  helper("mr-gemini", "gemini", { vision: true, tags: ["smart", "vision"] }),
  helper("professor-deep", "openrouter", { tags: ["smart"] }),
];

type Behaviour = "ok" | "rate_limit" | "broken" | "slow";

/** Fake providers: each model answers, fails or hangs as told, and every call is recorded. */
function fakeDeps(behaviour: Record<string, Behaviour> = {}, opts: { classifier?: string } = {}) {
  const calls: Array<{ provider: ProviderId; opts: StreamChatOptions }> = [];
  const failures: string[] = [];
  const make = (provider: ProviderId) => ({
    isConfigured: () => true,
    async *streamChat(o: StreamChatOptions) {
      calls.push({ provider, opts: o });
      if (o.model.startsWith("@cf/ibm-granite")) {
        if (!opts.classifier) throw new ProviderError("server", "no classifier");
        yield { type: "delta" as const, text: opts.classifier };
        return;
      }
      const id = o.model.split("/")[1].replace(/-model$/, "");
      const b = behaviour[id] ?? "ok";
      if (b === "rate_limit") throw new ProviderError("rate_limit", "429", 429);
      if (b === "broken") throw new ProviderError("not_found", "gone", 404);
      if (b === "slow") {
        // Hang until aborted. (The keep-alive timer stops Node exiting while
        // the unref'd AbortSignal.timeout is the only thing left pending.)
        await new Promise((_, reject) => {
          const keepAlive = setTimeout(() => reject(new Error("never aborted")), 5000);
          o.signal?.addEventListener("abort", () => {
            clearTimeout(keepAlive);
            reject(o.signal!.reason);
          });
        });
      }
      const merging = o.messages[o.messages.length - 1].content.includes("draft answers");
      yield { type: "delta" as const, text: merging ? `${id} combined` : `${id} draft` };
    },
  });
  const providers = Object.fromEntries(
    (["nvidia", "openrouter", "gemini", "workersai", "groq", "cerebras"] as ProviderId[]).map((p) => [p, make(p)]),
  ) as AnswerDeps["providers"];
  const deps: AnswerDeps = {
    providers,
    readPictures: async () => null,
    recordFailure: (h) => void failures.push(h.id),
    markHealthy: () => {},
    getHelpers: async () => HELPERS(),
    draftTimeoutMs: 200,
  };
  return { deps, calls, failures };
}

async function run(
  question: string,
  settings: Partial<ChatSettings>,
  deps: AnswerDeps,
  opts: { helperId?: string; helpers?: ServerHelper[]; subject?: string } = {},
) {
  const events: StreamEvent[] = [];
  for await (const e of answer(
    {
      helperId: opts.helperId ?? "atlas",
      helpers: opts.helpers ?? HELPERS(),
      messages: [{ role: "user", content: question }],
      subject: opts.subject,
      settings: { team: false, saver: false, auto: false, ...settings },
      maxTokens: 4096,
      signal: new AbortController().signal,
    },
    deps,
  )) {
    events.push(e);
  }
  const text = events.filter((e) => e.type === "delta").map((e) => (e as { text: string }).text).join("");
  const thinking = events.filter((e) => e.type === "thinking").map((e) => (e as { text: string }).text).join("");
  const helperEvent = events.find((e) => e.type === "helper") as { helperId: string } | undefined;
  return { events, text, thinking, picked: helperEvent?.helperId, last: events[events.length - 1] };
}

/* ---------------- settings ---------------- */

describe("settings validation", () => {
  it("treats missing settings as all off (old clients)", () => {
    assert.deepEqual(parseSettings(undefined), { team: false, saver: false, auto: false });
    assert.deepEqual(parseSettings(null), { team: false, saver: false, auto: false });
  });
  it("keeps only real booleans and ignores extra keys", () => {
    assert.deepEqual(parseSettings({ team: true, saver: "yes", auto: 1, admin: true }), { team: true, saver: false, auto: false });
    assert.deepEqual(parseSettings({ team: false, saver: true, auto: true }), { team: false, saver: true, auto: true });
  });
  it("rejects non-objects", () => {
    assert.deepEqual(parseSettings([true, true, true]), { team: false, saver: false, auto: false });
    assert.deepEqual(parseSettings("team"), { team: false, saver: false, auto: false });
  });
  it("Token saver lowers the token limit to about 40% and adds the brevity prompt", () => {
    const on = parseSettings({ saver: true });
    assert.equal(replyTokens(4096, on), 1638);
    assert.equal(replyTokens(4096, parseSettings({})), 4096);
    assert.ok(withSaver("base", on).endsWith(SAVER_PROMPT));
    assert.equal(withSaver("base", parseSettings({})), "base");
  });
});

/* ---------------- Team mode ---------------- */

describe("Team mode", () => {
  it("drafts with the lead plus 2 Helpers from other providers, then streams the lead's combined answer", async () => {
    const { deps, calls } = fakeDeps();
    const r = await run("Explain photosynthesis", { team: true }, deps, { helperId: "atlas" });
    const drafters = calls.filter((c) => !c.opts.messages.at(-1)!.content.includes("draft answers"));
    assert.equal(drafters.length, 3);
    const providers = new Set(drafters.map((c) => c.provider));
    assert.equal(providers.size, 3, "teammates come from different providers");
    assert.match(r.thinking, /^Asking Atlas, \w[\w-]* and \w[\w-]*…/);
    assert.equal(r.text, "atlas combined");
    const merge = calls.at(-1)!;
    assert.equal(merge.provider, "workersai");
    assert.match(merge.opts.messages.at(-1)!.content, /### Draft 1[\s\S]*### Draft 3/);
    assert.deepEqual(r.last, { type: "done" });
  });

  it("falls back to a normal single answer when every extra Helper fails", async () => {
    const { deps, calls, failures } = fakeDeps({ bolt: "rate_limit", rocket: "slow" });
    const r = await run("Explain photosynthesis", { team: true }, deps, { helperId: "atlas" });
    assert.match(r.thinking, /answering alone/);
    assert.equal(r.text, "atlas draft", "plain answer, not a merge");
    assert.equal(calls.length, 3, "the lead's own draft is the answer: no second call");
    assert.ok(!calls.at(-1)!.opts.messages.at(-1)!.content.includes("draft answers"));
    assert.deepEqual(failures, ["bolt"], "a failed teammate is recorded; a slow one (rocket) is just dropped");
    assert.deepEqual(r.last, { type: "done" });
  });

  it("hands over a teammate's draft if the lead can't combine", async () => {
    const { deps } = fakeDeps();
    let n = 0;
    const real = deps.providers.workersai.streamChat;
    deps.providers.workersai = {
      ...deps.providers.workersai,
      async *streamChat(o) {
        if (o.model.includes("atlas") && n++ > 0) throw new ProviderError("server", "boom", 500);
        yield* real(o);
      },
    };
    const r = await run("Explain photosynthesis", { team: true }, deps, { helperId: "atlas" });
    assert.match(r.text, / draft$/);
    assert.notEqual(r.picked, "atlas");
    assert.deepEqual(r.last, { type: "done" });
  });

  it("re-asks the lead when its draft and all extras fail", async () => {
    const { deps, calls } = fakeDeps({ bolt: "rate_limit", rocket: "broken" });
    let n = 0;
    const real = deps.providers.workersai.streamChat;
    deps.providers.workersai = {
      ...deps.providers.workersai,
      async *streamChat(o) {
        if (o.model.includes("atlas") && n++ === 0) throw new ProviderError("server", "hiccup", 500);
        yield* real(o);
      },
    };
    const r = await run("Explain photosynthesis", { team: true }, deps, { helperId: "atlas" });
    assert.equal(r.text, "atlas draft");
    assert.equal(n, 2, "atlas asked twice: the failed draft, then the plain answer");
    assert.ok(!calls.at(-1)!.opts.messages.at(-1)!.content.includes("draft answers"));
    assert.deepEqual(r.last, { type: "done" });
  });

  it("prefers teammates from other model families and fast Helpers", async () => {
    const { pickTeammates } = await import("@/lib/server/answer");
    const lead = helper("gemma", "workersai", { family: "gemma" });
    const twinA = helper("gemma-gemini", "gemini", { family: "gemma" });
    const twinB = helper("gemma-or", "openrouter", { family: "gemma" });
    const slowGiant = helper("giant", "nvidia", { family: "nemotron", speed: "slow" });
    const quick = helper("quick", "groq", { family: "gpt-oss" });
    const other = helper("deep", "openrouter", { family: "deepseek" });
    const picked = pickTeammates(lead, [twinA, twinB, slowGiant, quick, other]).map((h) => h.id);
    assert.deepEqual(picked, ["quick", "deep"]);
  });

  it("applies Token saver to the drafts and the merge", async () => {
    const { deps, calls } = fakeDeps();
    await run("Explain photosynthesis", { team: true, saver: true }, deps, { helperId: "atlas" });
    assert.equal(calls.length, 4);
    for (const c of calls) {
      assert.equal(c.opts.maxTokens, 1638);
      assert.ok(c.opts.system.includes(SAVER_PROMPT));
    }
  });

  it("keeps the error shape when the chosen Helper is busy", async () => {
    const helpers = HELPERS().map((h) => (h.id === "atlas" ? { ...h, status: "busy" as const } : h));
    const { deps } = fakeDeps();
    const r = await run("hi", { team: true }, deps, { helperId: "atlas", helpers });
    assert.equal(r.last.type, "error");
    const e = r.last as Extract<StreamEvent, { type: "error" }>;
    assert.equal(e.kind, "busy");
    assert.ok(e.message && Array.isArray(e.suggestions) && e.suggestions.length > 0);
  });
});

/* ---------------- Auto-pick ---------------- */

const MATH = "Solve 2x + 7 = 19 step by step";
const CODE = "Why does my Python function return None?\n```python\ndef add(a, b):\n    print(a + b)\n```";
const ESSAY = "Can you help me write an essay about climate change? I need a thesis statement and an outline.";

describe("Auto-pick", () => {
  it("sorts questions with keyword rules", () => {
    assert.equal(classifyByRules(MATH).category, "math");
    assert.equal(classifyByRules(CODE).category, "code");
    assert.equal(classifyByRules(ESSAY).category, "writing");
    assert.equal(classifyByRules("What is the capital of France?").category, "quick");
    assert.ok(classifyByRules(MATH).sure && classifyByRules(CODE).sure && classifyByRules(ESSAY).sure);
  });

  it("routes math, code and essay questions to the expected Helpers", async () => {
    const { deps } = fakeDeps();
    assert.equal((await run(MATH, { auto: true }, deps, { helperId: "rocket" })).picked, "sage");
    assert.equal((await run(CODE, { auto: true }, deps)).picked, "byte");
    assert.equal((await run(ESSAY, { auto: true }, deps)).picked, "mr-gemini");
  });

  it("says who it picked and why", async () => {
    const { deps } = fakeDeps();
    const r = await run(MATH, { auto: true }, deps);
    assert.match(r.thinking, /^Picked Sage for math\./);
    assert.equal(r.text, "sage draft");
  });

  it("skips busy and broken Helpers", async () => {
    const { deps } = fakeDeps();
    const busySage = HELPERS().map((h) => (h.id === "sage" ? { ...h, status: "busy" as const } : h));
    assert.equal((await run(MATH, { auto: true }, deps, { helpers: busySage })).picked, "atlas");
    // Broken Helpers are hidden, so they are missing from the list altogether.
    const noGemini = HELPERS().filter((h) => h.id !== "mr-gemini");
    assert.equal((await run(ESSAY, { auto: true }, deps, { helpers: noGemini })).picked, "gemma");
  });

  it("hands the question to the next Helper on the list when the pick fails", async () => {
    const { deps, failures } = fakeDeps({ "mr-gemini": "broken" });
    const r = await run(ESSAY, { auto: true }, deps);
    const order = r.events.filter((e) => e.type === "helper").map((e) => (e as { helperId: string }).helperId);
    assert.deepEqual(order, ["mr-gemini", "gemma"]);
    assert.match(r.thinking, /Mr-gemini couldn't answer, so Gemma is taking over/);
    assert.equal(r.text, "gemma draft");
    assert.deepEqual(failures, ["mr-gemini"]);
    assert.deepEqual(r.last, { type: "done" });
  });

  it("uses a tagged stand-in when nobody on the list is free", () => {
    const helpers = [helper("other-coder", "openrouter", { tags: ["coding"], featured: false }), helper("chatty", "openrouter")];
    assert.equal(rankForCategory("code", helpers)[0].id, "other-coder");
  });

  it("asks the classifier model only when the rules aren't sure", async () => {
    const { deps, calls } = fakeDeps({}, { classifier: "science" });
    const sure = await classifyQuestion(MATH, { workersai: deps.providers.workersai });
    assert.deepEqual(sure, { category: "math", by: "rules" });
    assert.equal(calls.length, 0);
    const unsure = await classifyQuestion("Tell me something interesting about bridges", { workersai: deps.providers.workersai });
    assert.deepEqual(unsure, { category: "science", by: "model" });
    // No classifier available: fall back to the rules' best guess.
    const offline = await classifyQuestion("Tell me something interesting about bridges", { workersai: undefined });
    assert.equal(offline.by, "rules");
  });

  it("uses the subject as a hint", () => {
    assert.equal(classifyByRules("Can you check my answer?", "math").category, "math");
  });

  it("with Team mode, drafts come from the same ranked list", async () => {
    const { deps, calls } = fakeDeps();
    const r = await run(MATH, { auto: true, team: true }, deps, { helperId: "professor-deep" });
    assert.equal(r.picked, "sage");
    const drafters = calls.slice(0, 3).map((c) => c.opts.model.split("/")[1].replace(/-model$/, ""));
    // math list: sage, atlas, bolt, rocket… -> other providers first: bolt (groq), rocket (cerebras)
    assert.deepEqual(drafters.sort(), ["bolt", "rocket", "sage"]);
    assert.equal(r.text, "sage combined");
  });
});
