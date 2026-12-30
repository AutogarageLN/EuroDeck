import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// `next dev` krijgt een eigen buildmap (.next-dev). Zo overschrijft een
// `next build` / `next start` in dezelfde map nooit de cache van de draaiende
// dev-server (oorzaak van "Cannot find module './181.js'" en witte schermen).
export default function config(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    images: {
      unoptimized: true,
    },
  };
}
