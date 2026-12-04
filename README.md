# 🍎 Homeroom Helpers

**Your study squad, always free.** A friendly, school-themed site where students chat with lots of free AI models, which the site calls **Helpers**. The models come from three free tiers:

| Classroom | Provider | Key |
|---|---|---|
| 🟩 NVIDIA Classroom | build.nvidia.com (`integrate.api.nvidia.com/v1`) | `NVIDIA_API_KEY` |
| 🐋 DeepSeek Den + 🎒 More Free Friends | OpenRouter (`openrouter.ai/api/v1`, every `:free` model) | `OPENROUTER_API_KEY` |
| 🌻 Gemini Garden | Google AI Studio (Gemini API) | `GEMINI_API_KEY` |

> The visible UI never uses the word "AI". Models are always called "Helpers". Model names from providers are also scrubbed (for example, "Mistral AI" becomes "Mistral").

## Features

- **Home:** a chalkboard hero, subject quick-starts, and a Helper grid grouped by classroom. Filter by ⚡ Fast, 🧠 Smart, 👀 Reads Images or 💻 Coding, or search.
- **Persona cards:** each card has an emoji avatar, nickname, the friendly model name ("aka …"), a specialty, a speed badge (⚡ / 🐢), a "can see pictures" badge and a live **Free / Busy** tag.
- **Study desk (`/chat`):** a Helper picker, notebook-paper chat, streaming replies, Markdown + tables + KaTeX math, copyable code blocks, collapsible "Scratch work" for Helpers that think out loud, photo upload (downscaled in the browser) for Helpers that can see pictures, Stop, and 🧽 Clear desk.
- **Busy handling:** when a provider returns 429, the student sees *"This Helper is on a break, try another!"* with one-tap **Switch to …** buttons. Switching re-asks the same question.
- **Compare (`/compare`):** ask up to 3 Helpers one question and read the answers side by side. On phones the columns swipe.
- **Subjects:** Math, Writing, Science, History and Coding. Each one adds teaching instructions to the Helper and offers starter questions.
- **🎒 Study Kit:** a Pomodoro timer (keeps running across pages, rings a bell), a flashcard maker ("Make flashcard" from any answer), and a "Save to notebook" list. All of it is kept in `localStorage`.
- Mobile-first layout, 44px+ tap targets, AA-contrast colors, keyboard focus rings, reduced-motion support, and a pencil-scribble loading animation.

## Quick start

```bash
npm install
cp .env.example .env.local     # then paste your keys
npm run dev                     # http://localhost:3000
# production:
npm run build && npm start
```

You can start with any one key; the other classrooms just stay hidden. Under **Home → Teacher's corner** the site lists which keys are missing.

## Getting the free keys

### 1. NVIDIA: build.nvidia.com
1. Go to **https://build.nvidia.com** and sign in (or create a free NVIDIA developer account).
2. Open any model (for example a Nemotron model) and click **Get API Key** → **Generate Key**.
3. Copy the key (it starts with `nvapi-`) into `NVIDIA_API_KEY`.

The free developer tier comes with rate limits (around 40 requests per minute, shared by all models on the key). The site reads `GET /v1/models`, which lists every hosted endpoint your key can call. On the free tier, those are the models marked **Free Endpoint** on build.nvidia.com. Embedding, reranking, safety and speech models aren't chat models, so `helpers.json` hides them by pattern. Anything else that errors gets hidden automatically.

### 2. OpenRouter: openrouter.ai
1. Sign up at **https://openrouter.ai**.
2. Open **https://openrouter.ai/keys** → **Create Key**.
3. Copy it (it starts with `sk-or-`) into `OPENROUTER_API_KEY`.

The site fetches `https://openrouter.ai/api/v1/models` and lists every model whose id ends in `:free`, plus the `openrouter/free` router ("Surprise Sub"). Free models have per-minute and per-day limits. Buying a small amount of credit raises the daily limit, but it isn't required.

### 3. Google Gemini: aistudio.google.com
1. Go to **https://aistudio.google.com/apikey** and sign in with a Google account.
2. Click **Create API key**.
3. Copy it into `GEMINI_API_KEY`.

The model list is read from the API at startup (`GET /v1beta/models`), because Google renames models often. Featured Helpers are matched by prefix (see `match` below). If a model has no free quota (Google answers `limit: 0`), it is hidden.

### 4. Cloudflare Workers AI (no key)
When the site runs on Cloudflare Workers, the `"ai": { "binding": "AI" }` entry in `wrangler.jsonc` opens the Cloudflare group with no key at all. It uses your account's free daily allowance: 10,000 "neurons" a day on the free plan, which is a few hundred answers. When that runs out, those Helpers show as Busy until it resets.
- Models that need Cloudflare's paid plan or a license agreement are hidden automatically.
- A few special-purpose ones are hidden in `helpers.json`.

### 5. Groq: console.groq.com
1. Go to **https://console.groq.com/keys**, sign in and click **Create API Key**.
2. Copy it into `GROQ_API_KEY`.

Groq is a free tier with per-model rate limits. Speech and safety models are hidden.

### 6. Cerebras: cloud.cerebras.ai
1. Sign in at **https://cloud.cerebras.ai**.
2. Open **API Keys** and create one.
3. Copy it into `CEREBRAS_API_KEY`.

Cerebras is a free tier with daily token limits.

## Admin: `helpers.json`

Rename, reorder, feature or hide Helpers **without touching code**. The file is re-read whenever it changes, so you don't need a rebuild or restart.

```jsonc
{
  "settings": {
    "refreshMinutes": 60,               // how often model lists are re-fetched
    "busyCooldownSeconds": 60,          // Busy time after a 429 (if the provider doesn't say)
    "hiddenAfterErrorMinutes": 30,      // how long a failing Helper stays hidden
    "maxReplyTokens": 4096,
    "requestsPerMinutePerVisitor": 20,  // protects your free quota
    "probeOnStartup": { "nvidia": "featured", "gemini": "featured", "openrouter": "none" }, // none | featured | all
    "autoDiscover":   { "nvidia": true, "openrouter": true, "gemini": true },
    "rateLimitScope": { "nvidia": "provider", "openrouter": "model", "gemini": "model" }
  },
  "classrooms": [ { "id": "nvidia", "name": "NVIDIA Classroom", "emoji": "🟩", "blurb": "…" } ],   // display order
  "classroomRules": [ { "provider": "openrouter", "match": ["*deepseek*"], "classroom": "deepseek" } ],
  "hide": [ "nvidia:*embed*", "gemini:*tts*" ],   // "provider:glob" patterns, for auto-discovered models only
  "helpers": [                                     // listed Helpers come first, in this order
    {
      "provider": "nvidia",
      "model": "nvidia/nemotron-3-ultra-550b-a55b", // exact id; "mistral-nemotron" also matches "mistralai/mistral-nemotron"
      "match": ["*nemotron*ultra*"],                // fallback globs if the exact id is gone (stable names preferred over previews)
      "nickname": "Principal Nemo",
      "realName": "…",                              // optional: the "aka" line
      "emoji": "🎓",
      "specialty": "The smartest in school…",
      "speed": "slow",                              // fast | slow
      "vision": false,                              // can see pictures
      "tags": ["smart"],                            // fast | smart | vision | coding
      "classroom": "nvidia",
      "featured": true,                             // ⭐ badge
      "hidden": false,                              // true = never show
      "assumeAvailable": false,                     // show even if not in the provider's list
      "backups": ["openrouter:nvidia/*nemotron*:free"], // suggested first when this Helper is busy
      "persona": "Speak like a cheerful school principal." // extra system-prompt text
    }
  ]
}
```

Notes:

- **Hiding:** set `"hidden": true` on a listed Helper, or add a `provider:glob` pattern to `hide` for auto-discovered ones. Set `autoDiscover.<provider>` to `false` to show only the Helpers you list.
- **Rename an auto-discovered model:** add an entry with its `provider` + `model` and a `nickname`, without `featured`.
- The model IDs in the shipped `helpers.json` come from the spec this project was built from. If a provider doesn't offer one, that Helper doesn't appear (or its `match` pattern picks the closest current model). Check the server log on startup: it prints how many models each provider listed and which Helpers were hidden, and why.

## Deploying to Cloudflare Workers

The site runs on Cloudflare Workers through the OpenNext adapter (`open-next.config.ts`, `wrangler.jsonc`).

1. **Token.** Create a Cloudflare API token with **Account → Workers Scripts → Edit**. Add **Workers KV Storage → Edit** if you want the shared cache.
2. **workers.dev address.** Open *Workers & Pages* in the dashboard once, so Cloudflare creates your `<name>.workers.dev` subdomain. You can rename it under *Account details → Subdomain*.
3. **Deploy.**
   ```bash
   npm run deploy            # build + upload static files to Workers Static Assets
   npm run deploy:embedded   # alternative: bakes the static files into the Worker
   ```
   Use `deploy:embedded` when the normal deploy fails at the asset upload step. This happens behind proxies that rewrite the `Authorization` header (it breaks Cloudflare's one-time upload token). It drops KaTeX's duplicate woff/ttf fonts and stays under the free plan's 3 MB limit.
4. **Keys.** In the dashboard, add `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY` (and optionally `GROQ_API_KEY`, `CEREBRAS_API_KEY`) under *Workers & Pages → homeroom-helpers → Settings → Variables and Secrets* as **Secrets**. You can also use `npx wrangler secret put NVIDIA_API_KEY` (and the same for the other two).
5. **Optional shared cache.** Run `npx wrangler kv namespace create HH_CACHE` and paste the id into `kv_namespaces` in `wrangler.jsonc`. Without it, each Worker instance keeps its own model list and health checks in memory.

Notes:
- Builds for Workers use webpack (`next build --webpack`). `scripts/patch-worker.mjs` patches one dynamic `require` that Workers can't run.
- Local check in the real Workers runtime: `npm run preview`.

## Pictures

Students can attach up to 4 pictures by tapping 📷, pasting or drag-and-drop.
- Helpers with 👀 see the pictures directly.
- Every other Helper still gets them: a free picture-reading Helper writes notes first. It prefers Gemini, then fast and featured vision Helpers, and transcribes text, math (as LaTeX) and diagrams. Those notes are passed along with the question.
- The notes show in a collapsible "👀 Picture notes" panel. They're reused for follow-up questions and cached for 10 minutes by picture hash. See `src/lib/server/pictureReader.ts`.

## Chat settings (gear button)

The gear next to "Clear chat" opens three switches. They're saved in the browser (localStorage key `hh:settings`) and sent with every chat request as `settings: { auto, team, saver }`. Missing or non-boolean values count as off, so older pages keep working.

- **Auto-pick** (on by default): the server ignores the chosen Helper and picks one per question. Keyword rules (plus the selected subject) sort the question into math, code, writing, science, history, quick, pictures or general. Only when the rules aren't sure does a small Workers AI model (`CLASSIFIER_MODEL`) decide. Each category has a ranked list of Helper ids in `AUTO_ROUTES` (`src/lib/server/autoPick.ts`): edit it to change who answers what. Busy or hidden Helpers are skipped, and if the pick fails before writing anything, the next two on the list take over. The answer's scratch work says "Picked Sage for math."
- **Team mode**: the lead Helper and two teammates draft answers in parallel (25 s limit each; failures are dropped). Teammates come from other providers and other model families, fast ones first. The lead then combines the drafts into one streamed answer. If no teammate makes it, the lead's own draft is the answer.
- **Token saver**: adds "Answer as briefly as possible…" to the system prompt and cuts max output tokens to 40% of `maxReplyTokens`, for every call (drafts and merge too).

Compare mode only uses Token saver (it already asks specific Helpers side by side). The logic lives in `src/lib/server/answer.ts`; tests in `tests/chat-settings.test.ts` (`npm test`).

## How it works

```
browser ──/api/helpers──▶ registry ──▶ provider adapters ──▶ NVIDIA / OpenRouter / Gemini
        ──/api/chat────▶ (keys live here, server only)
```

- `src/lib/server/providers/`: one small adapter per provider. NVIDIA and OpenRouter share `openaiCompat.ts`. `gemini.ts` translates to and from Gemini's `contents/parts` format (and works around Gemma models rejecting system instructions). Every adapter turns errors into a `ProviderError` with a `kind` (`rate_limit`, `not_found`, `quota_zero`, …).
- `src/lib/server/registry.ts`: loads model lists (cached and refreshed in the background), merges them with `helpers.json`, probes featured Helpers at startup, and gives each Helper an opaque id. Real model ids never reach the browser.
- `src/lib/server/status.ts`: the in-memory health board. A **429 marks the Helper Busy** until `Retry-After` (or the cooldown). For NVIDIA the whole provider goes Busy, because its limit is per key. OpenRouter's daily free cap also applies provider-wide. **Any other error hides the Helper** for `hiddenAfterErrorMinutes`, then it gets another chance.
- `src/lib/server/similar.ts`: picks "Switch to …" suggestions. Admin `backups` come first, then the same model family on another provider, then shared tags, speed and classroom. It never suggests a Busy Helper and only suggests picture-readers when a photo was sent.
- `src/app/api/chat/route.ts`: validates input (message count and size, image type and size), applies a per-visitor rate limit, builds the system prompt (persona + subject), and streams NDJSON events (`delta`, `thinking`, `status`, `picture_notes`, `helper`, `error`, `done`). The answer itself is put together in `answer.ts` (see Chat settings). When the student presses Stop, the upstream request is cancelled too.
- `src/instrumentation.ts`: warms up the registry when the server starts.

State is in memory. That's fine for one server; for several instances, move `status.ts` and `rateLimit.ts` to a shared store such as Redis.

## Project layout

```
helpers.json                 admin config
src/app/                     pages (/, /chat, /compare) + API routes
src/components/              UI (HelperCard, HelperGrid, ChatView, CompareView, study/…)
src/lib/shared/              types + subjects (safe for browser and server)
src/lib/server/              providers, registry, status, prompts (server only)
src/lib/client/              hooks: helper list, localStorage store, streaming
```

## Scripts

- `npm run dev`: development server
- `npm run build` / `npm start`: production
- `npm run lint`: ESLint
- `npm test`: unit tests (settings, Team mode, Auto-pick routing) against fake providers
