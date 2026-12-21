// The page CSP (features/security/csp.ts, src/proxy.ts): scripts only with the request's nonce, and every path
// gets exactly one policy - from the proxy, or from next.config.ts where the proxy does not run. Two policies on
// one response would both be enforced, and the static one would block the nonce scripts.
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
// The matcher Next itself uses for next.config headers().
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../../../next.config";
import { config, proxy } from "@/proxy";
import { NON_PAGE_POLICY, newNonce, pagePolicy } from "@/features/security/csp";

const scriptSrc = (policy: string) => policy.split("; ").find((d) => d.startsWith("script-src ")) ?? "";

describe("page policy", () => {
  it("runs scripts by nonce only, never inline without it", () => {
    const s = scriptSrc(pagePolicy("abc", false));
    expect(s).toContain("'nonce-abc'");
    expect(s).toContain("'strict-dynamic'");
    expect(s).not.toContain("'unsafe-inline'");
    expect(s).not.toContain("'unsafe-eval'");
    expect(scriptSrc(NON_PAGE_POLICY)).toBe("script-src 'self'");
    expect(pagePolicy("abc", false)).toContain("frame-ancestors 'none'");
  });

  it("makes a new nonce for every request", () => {
    expect(newNonce()).not.toBe(newNonce());
  });

  it("the proxy sends the same nonce to the browser and to Next", () => {
    const res = proxy(new NextRequest("http://localhost/acme"));
    const sent = res.headers.get("Content-Security-Policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(sent)?.[1];
    expect(nonce).toBeTruthy();
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(sent);
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    const again = proxy(new NextRequest("http://localhost/acme")).headers.get("Content-Security-Policy");
    expect(again).not.toBe(sent);
  });
});

describe("one policy per path", async () => {
  const rules = (await nextConfig.headers?.()) ?? [];
  const configCsp = rules.filter((r) => r.headers.some((h) => h.key.toLowerCase() === "content-security-policy"));
  const fromConfig = (path: string) => configCsp.some((r) => getPathMatch(r.source, { strict: true, removeUnnamedParams: true })(path) !== false);
  const fromProxy = (path: string) => config.matcher.some((m) => new RegExp(`^${m}$`).test(path));

  it("pages from the proxy, everything else from next.config", () => {
    const pages = ["/", "/acme", "/acme/dashboard", "/acme/people/T.%20Vogel", "/admin/login", "/api"];
    const rest = ["/api/health", "/api/v1/cases", "/_next/static/chunks/main.js", "/_next/image", "/brand/logo.png", "/icon.png", "/favicon.ico", "/acme/x/report.pdf"];
    for (const p of pages) expect([p, fromProxy(p), fromConfig(p)]).toEqual([p, true, false]);
    for (const p of rest) expect([p, fromProxy(p), fromConfig(p)]).toEqual([p, false, true]);
  });
});
