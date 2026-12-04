// OpenNext config for Cloudflare Workers (see https://opennext.js.org/cloudflare).
// No incremental cache is needed: pages are tiny and all data comes from API routes.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig();

// Build the Worker with webpack: @opennextjs/cloudflare 1.20.19 + Next 16.5's
// Turbopack output fails to render pages on workerd ("a3.then is not a function"
// in client-chunk loading). Local `npm run dev` / `npm run build` still use Turbopack.
config.buildCommand = "npx next build --webpack";

export default config;
