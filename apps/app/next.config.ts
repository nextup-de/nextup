import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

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

// Browser-side guard rails (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md,
// "Without Nonces"). Everything the app loads is its own: fonts are self-hosted by next/font, there
// are no third-party scripts (CLAUDE.md), so 'self' is the whole allow-list. 'unsafe-inline' for
// scripts is what Next's own hydration needs without nonces; nonces would force every page dynamic.
// No upgrade-insecure-requests: it would break the plain-http laptop setup (http://localhost).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Nobody may frame the app: a login or a "delete company" button inside someone else's page
  // is how clickjacking works.
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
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
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
