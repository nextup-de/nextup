import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { NON_PAGE_POLICY } from "./src/features/security/csp";

const isDev = process.env.NODE_ENV === "development";

// The version of the message catalogs the browser fetches (src/i18n/load.ts): a hash of src/i18n, so a deploy that
// changes no text keeps every browser's copy. "dev" in development, where the route never lets a browser keep one.
function i18nVersion(): string {
  if (isDev) return "dev";
  const dir = path.join(process.cwd(), "src", "i18n");
  const hash = createHash("sha256");
  try {
    for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
      if (f.endsWith(".ts") || f.endsWith(".tsx")) hash.update(f).update(readFileSync(path.join(dir, f)));
    }
  } catch {
    return "dev"; // no sources here (a runtime image): the value the build inlined is the one in use
  }
  return hash.digest("hex").slice(0, 16);
}

// Browser-side guard rails. The page policy, with a nonce per request, comes from the proxy
// (src/features/security/csp.ts); what the proxy does not see gets NON_PAGE_POLICY here. One policy per response,
// never two: a browser enforces both, and the static one would block the nonce scripts.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone for our own pages only (dictation in the raise composer, Kevin 5 Dec 2026); frames and other
  // origins still may not, and the browser still asks the person once.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
  // Browsers ignore HSTS over plain http, so sending it everywhere is safe; over https it pins
  // the host to https for a year.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Self-hosting on the Hetzner box: emits .next/standalone with its own minimal server.js and
  // only the node_modules it actually traced, so the runtime image needs no npm install.
  // `public` and `.next/static` are NOT included by this - ops/Dockerfile copies them itself.
  output: "standalone",
  // Workspace packages ship as TypeScript source (packages/*); Next compiles them with the app.
  transpilePackages: ["@nextup/contracts"],
  poweredByHeader: false,
  env: { NEXTUP_I18N_VERSION: i18nVersion() },
  // Dev only: bottom-left is the bug icon's place (components/report), bottom-right the dev panel.
  devIndicators: { position: "top-left" },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // The proxy's matcher (src/proxy.ts), turned around: these never reach it, so never get the page policy.
      { source: "/:path(_next/.*|api/.*|.*\\.(?:png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|otf|css|js|map|txt|xml|json|webmanifest|pdf))", headers: [{ key: "Content-Security-Policy", value: NON_PAGE_POLICY }] },
    ];
  },
};

export default nextConfig;
