import type { NextConfig } from "next";

// Everything interesting happens on the client or in API routes, so we keep
// classic (non-cached) rendering. Route handlers proxy to the providers.
// Tailwind is wired up through postcss.config.mjs.
const nextConfig: NextConfig = {};

export default nextConfig;
