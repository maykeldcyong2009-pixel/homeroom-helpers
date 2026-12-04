import type { NextConfig } from "next";

// Everything interesting happens on the client or in API routes, so we keep
// classic (non-cached) rendering. Route handlers proxy to the providers.
// Tailwind is wired up through postcss.config.mjs.

const dev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy: the page may only run its own scripts, frame
 * YouTube/Spotify players, and talk to its own API (plus the two oEmbed
 * lookups and Wikipedia for the map game's photos). Inline scripts/styles are
 * allowed because Next.js and KaTeX need them; `eval` only in dev.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://www.youtube.com https://open.spotify.com https://en.wikipedia.org${dev ? " ws: http://localhost:*" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://open.spotify.com",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // No other site can put this one in a frame (stops click-jacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
