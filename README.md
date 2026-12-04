# Homeroom Helpers

**Your study squad, always free.** A study website where students chat with free models, called **Helpers**, from six providers in one place. No sign-up, no paid plan.

**Live site:** https://homeroom-helpers.homerooms.workers.dev

![Home page](docs/screenshots/home.png)

| Chat, with Auto-pick choosing the Helper | Settings: Auto-pick, Team mode, Token saver |
|---|---|
| ![Chat](docs/screenshots/chat.png) | ![Settings](docs/screenshots/settings.png) |

<img src="docs/screenshots/phone.png" alt="Chat on a phone" width="260">

## Why

Most study chat tools need an account or a paid plan, and the free model offers are scattered across many companies, each with its own sign-up and limits. Homeroom Helpers puts them behind one simple site:

- **Dozens of free Helpers** from NVIDIA, OpenRouter, Google Gemini, Cloudflare Workers AI, Groq and Cerebras.
- **Keys stay on the server.** Students never see or need one, and real model ids never reach the browser.
- **It keeps working.** When a free model hits its limit, the site switches or suggests a similar Helper.
- **Free to run.** It runs on Cloudflare's free plan, so any student or teacher can host a copy.

## Features

- **Study chat (`/chat`):** streaming answers with Markdown, tables, math (KaTeX) and copyable code. Thinking models show their "Scratch work" in a fold-out. There's Stop, starter questions for each subject, and saved chats: every conversation is kept in the browser (text only), so the **Chats** panel can search and reopen any of them. **Clear chat** deletes the open chat; the panel also has New chat, delete for each chat and Delete all chats.
- **Pictures:** attach up to 4 photos of homework. Every Helper can use them, even ones that can't see images (see [Pictures](#pictures)).
- **Settings (gear button):**
  - **Auto-pick** sends each question to the Helper best at it (math, code, writing…).
  - **Team mode** has three Helpers draft answers and combines them.
  - **Token saver** asks for short answers to stretch the free limits.
- **Compare (`/compare`):** ask up to 3 Helpers the same question and read the answers side by side.
- **Subjects:** Math, Writing, Science, History and Coding. Each one adds teaching instructions and starter questions.
- **Study Kit:** a focus timer, flashcards ("Make flashcard" from any answer) and a notebook ("Save to notebook"). All of it is kept in the browser.
- **Busy handling:** a rate-limited Helper shows as Busy, with one-tap "Switch to …" buttons that re-ask the question.
- **Games (`/games`):** quick brain breaks, with best scores kept in the browser:
  - **Star Typer:** a 30 s / 60 s typing test (WPM, accuracy and "keys to practice") plus Meteor words, where you type falling words to zap them.
  - **Word Orbit:** find a hidden 5-letter word in 6 guesses.
  - **Fusion:** slide and fuse numbers up to 2048.
  - **Comet Trail:** steer a growing comet to collect stardust.
  - **Star Pairs:** a memory card game.
  - **Math Sprint:** 60 seconds of arithmetic that gets harder as you go.
  - **Star Forge:** a clicker. Tap the star for stardust and build 12 kinds of buildings that make it for you. It has upgrades (building tiers, global boosts, taps that earn a share of your per-second rate), bulk buy and sell, shooting stars with three bonuses, 80+ achievements (+2% each), Rebirth for Nebula Shards that buy permanent perks, offline earnings, a news ticker, stats and an export/import save code. Rules: `src/lib/games/forge.ts`.
  - **Galaxy Tycoon:** an idle tycoon. Grow space businesses and hire managers to run them (progress saves, with earnings while away).
  - **Comet Café:** a 21-day business sim. Read the forecast, then set cups, price and signs.
  - **Pinpoint:** a map guessing game. See a photo of a famous place (120+ landmarks and natural wonders), drop a pin on a zoomable world map, and score up to 5,000 points a round by how close you are. Play the whole world or one region; a hint shows the area for half the points. Photos and facts come from Wikipedia's public page-summary API in the browser; country outlines from Natural Earth (public domain, `public/games/world.txt`). Rules: `src/lib/games/geo.ts`, places: `src/lib/games/places.ts`.
- **Music (`/music`):** a small music app: "For you" with songs related to what you last played ("Because you listened to…", "More from…"), top songs, genre chips, search, artist pages and Liked songs, plus pasting Spotify links. Songs are YouTube's audio-only song uploads, never music videos (needs `YOUTUBE_API_KEY`); "For you" has rows based on your Liked songs and what you played; Spotify links play in Spotify's own player. The player sits at the side of every page: drag it anywhere by its top bar, resize it to any size from its corner handle, or minimize it. Minimizing turns it into a "dynamic island" at the top: Spotify links become a small pill; songs become a black capsule with the cover, the song name and controls, and keep playing, even when you skip or pick another song. Drag the bar on the island's bottom edge down or up to make it taller or shorter (YouTube requires its player to stay visible, at least 200 x 200). It can play your last song at a low volume as soon as you open the site; if the browser blocks sound until you tap, it plays muted and the sound comes on with your first tap.
- **Videos (`/videos`):** a small YouTube inside the site: a home feed with topic chips, search, a watch page (player, channel, description, comments, "up next" from the same channel with autoplay, theater mode, save and share), channel pages, plus History and Watch later saved on the device. Videos play in YouTube's own player (privacy-enhanced mode). Browsing needs `YOUTUBE_API_KEY` (step 7); without it, pasted links still play. Safe Search is set to strict and every answer is cached to save quota.
- **Design:** a deep purple-and-blue night sky with interactive stars, a constellation logo, Geist font and simple line icons. Built mobile-first with keyboard support and reduced-motion support.

> The visible site never uses the word "AI". Models are always called "Helpers", and provider model names are scrubbed (for example, "Mistral AI" becomes "Mistral").

## Quick start

```bash
npm install
cp .env.example .env.local     # then paste your keys
npm run dev                     # http://localhost:3000
npm test                        # unit tests
```

You can start with any one key; the other providers just stay hidden. The home page's **Setup notes** list which keys are missing. Cloudflare Workers AI needs no key, but it only works on Workers (see [Deploying](#deploying-to-cloudflare-workers)).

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

### 7. YouTube browsing (optional): console.cloud.google.com

Without a key the Videos tab still plays pasted links. To turn on the feed, search, channels and comments:
1. In the Google Cloud console, create a project and enable **YouTube Data API v3**.
2. Under **Credentials**, create an API key (restrict it to the YouTube Data API v3).
3. Add it as the secret `YOUTUBE_API_KEY` (Cloudflare: Workers & Pages → your worker → Settings → Variables and Secrets).

The free quota is 10,000 units a day. A search (or a topic chip) costs about 101 units; the home feed, a watch page, a channel or comments cost 1 to 3. Every answer is cached in memory and in KV (searches for 6 hours), so repeated searches are free. If the quota runs out, the page says so and pasted links still play; it resets at midnight Pacific time.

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

Students can attach up to 4 pictures with the picture button, by pasting, or by drag-and-drop.
- Helpers marked "Reads Images" see the pictures directly.
- Every other Helper still gets them: a free picture-reading Helper writes notes first. It prefers Gemini, then fast and featured vision Helpers, and transcribes text, math (as LaTeX) and diagrams. Those notes are passed along with the question.
- The notes show in a collapsible "Picture notes" panel. They're reused for follow-up questions and cached for 10 minutes by picture hash. See `src/lib/server/pictureReader.ts`.

## Chat settings (gear button)

The gear next to "Clear chat" opens three switches. They're saved in the browser (localStorage key `hh:settings`) and sent with every chat request as `settings: { auto, team, saver }`. Missing or non-boolean values count as off, so older pages keep working.

- **Auto-pick** (on by default): the server ignores the chosen Helper and picks one per question. Keyword rules (plus the selected subject) sort the question into math, code, writing, science, history, quick, pictures or general. Only when the rules aren't sure does a small Workers AI model (`CLASSIFIER_MODEL`) decide. Each category has a ranked list of Helper ids in `AUTO_ROUTES` (`src/lib/server/autoPick.ts`): edit it to change who answers what. Busy or hidden Helpers are skipped, and if the pick fails before writing anything, the next two on the list take over. The answer's scratch work says "Picked Sage for math."
- **Team mode**: the lead Helper and two teammates draft answers in parallel (25 s limit each; failures are dropped). Teammates come from other providers and other model families, fast ones first. The lead then combines the drafts into one streamed answer. If no teammate makes it, the lead's own draft is the answer.
- **Token saver**: adds "Answer as briefly as possible…" to the system prompt and cuts max output tokens to 40% of `maxReplyTokens`, for every call (drafts and merge too).

Compare mode only uses Token saver (it already asks specific Helpers side by side). The logic lives in `src/lib/server/answer.ts`; tests in `tests/chat-settings.test.ts` (`npm test`).

## How it works

```
browser ──/api/helpers──▶ registry ──────────▶ provider adapters ──▶ NVIDIA / OpenRouter / Gemini
        ──/api/chat────▶ answer.ts (settings)        (keys live here,     Cloudflare / Groq / Cerebras
                                                       server only)
```

- `src/lib/server/providers/`: one small adapter per provider. NVIDIA, OpenRouter, Groq, Cerebras and Workers AI share `openaiCompat.ts`. `gemini.ts` translates to and from Gemini's `contents/parts` format (and works around Gemma models rejecting system instructions). Every adapter turns errors into a `ProviderError` with a `kind` (`rate_limit`, `not_found`, `quota_zero`, …).
- `src/lib/server/registry.ts`: loads model lists (cached and refreshed in the background), merges them with `helpers.json`, probes featured Helpers at startup, and gives each Helper an opaque id. Real model ids never reach the browser.
- `src/lib/server/status.ts`: the in-memory health board. A **429 marks the Helper Busy** until `Retry-After` (or the cooldown). For NVIDIA the whole provider goes Busy, because its limit is per key. OpenRouter's daily free cap also applies provider-wide. **Any other error hides the Helper** for `hiddenAfterErrorMinutes`, then it gets another chance.
- `src/lib/server/similar.ts`: picks "Switch to …" suggestions. Admin `backups` come first, then the same model family on another provider, then shared tags, speed and classroom. It never suggests a Busy Helper and only suggests picture-readers when a photo was sent.
- `src/app/api/chat/route.ts`: accepts only JSON from this site's own pages, caps the body size while reading it, validates input (message count and size, image type and size, helper and subject ids), applies a per-visitor rate limit, builds the system prompt (persona + subject), and streams NDJSON events (`delta`, `thinking`, `status`, `picture_notes`, `helper`, `error`, `done`). The answer itself is put together in `answer.ts` (see Chat settings). When the student presses Stop, the upstream request is cancelled too.
- `src/instrumentation.ts`: warms up the registry when the server starts.

State is in memory. That's fine for one server; for several instances, move `status.ts` to a shared store such as Redis.

### Security

- API keys only live in server env vars / Cloudflare secrets; the browser only ever talks to `/api/*`.
- Every page sends security headers (`next.config.ts`): a Content Security Policy (only the site's own scripts; frames only from YouTube and Spotify; no plugins; no other site may frame this one), `X-Frame-Options: DENY`, `nosniff`, HSTS, a strict referrer policy and a Permissions-Policy that turns off camera, microphone, location and payments.
- Rate limits per visitor IP: an exact in-memory limit plus Cloudflare's shared rate limiter (`ratelimits` in `wrangler.jsonc`: chat 20/min, YouTube 120/min, YouTube searches 20/min), see `allowShared()` in `src/lib/server/rateLimit.ts`.
- YouTube search budget: a search costs 100 of the 10,000 daily units, so searches that really reach YouTube are counted per day in KV: 85 for the whole site and 30 per visitor (`spendSearch()` in `src/lib/server/youtube.ts`). Cached answers don't count.
- Chat input: JSON only, same-site `Origin` only, body capped at about 26 MB (4 pictures), ids checked against a strict pattern. Markdown is rendered without raw HTML, and links only open `http(s)` in a new tab.
- Things saved in the browser (chats, game progress, liked songs) live only on that device. Someone can change their own copy with the browser's dev tools, but that only affects them.

## Project layout

```
helpers.json                 admin config
src/app/                     pages (/, /chat, /compare, /games/*) + API routes
src/components/              UI (HelperCard, HelperGrid, ChatView, CompareView, study/…, games/…)
src/lib/games/               game rules and word lists (pure, unit tested)
public/games/words5.txt      5-letter words accepted in Word Orbit
src/lib/shared/              types + subjects (safe for browser and server)
src/lib/server/              providers, registry, status, prompts, answer + autoPick (server only)
src/lib/client/              hooks: helper list, localStorage store, settings, streaming
tests/                       unit tests (npm test)
docs/screenshots/            images for this README
```

## Scripts

- `npm run dev`: development server
- `npm run build` / `npm start`: production
- `npm run lint`: ESLint
- `npm test`: unit tests (settings, Team mode, Auto-pick routing against fake providers, and the game rules)

## License

[MIT](LICENSE) © 2026 Maykel Calvo

The Word Orbit guess list comes from [an-array-of-english-words](https://github.com/words/an-array-of-english-words) (MIT, see `public/games/words5-LICENSE.txt`).
