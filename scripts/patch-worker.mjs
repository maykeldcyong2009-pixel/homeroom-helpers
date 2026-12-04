/**
 * Post-build fix for Cloudflare Workers (run after `opennextjs-cloudflare build`).
 *
 * Next.js 16.5 added `getMiddlewareConfig()`, which loads
 * `.next/server/functions-config-manifest.json` with a dynamic `require()`.
 * Workers can't do that, and @opennextjs/cloudflare 1.20.19 doesn't patch it
 * yet, so every request fails with "Dynamic require ... is not supported".
 *
 * This app has no middleware/proxy, so the method can simply report
 * "no middleware config". If a future OpenNext release handles this itself,
 * the pattern won't be found and this script just prints a note.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = ".open-next/server-functions/default/handler.mjs";
const src = readFileSync(file, "utf8");
const pattern = /getMiddlewareConfig\(\)\{(?!return;)/g;
const count = (src.match(pattern) ?? []).length;

if (count === 0) {
  console.log("[patch-worker] getMiddlewareConfig not found (already handled upstream?), nothing to do.");
} else {
  writeFileSync(file, src.replace(pattern, "getMiddlewareConfig(){return;"));
  console.log(`[patch-worker] patched getMiddlewareConfig (${count}x).`);
}
