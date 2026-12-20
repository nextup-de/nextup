// The Content-Security-Policy of every page (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md,
// "Nonces"). The proxy makes a fresh nonce per request and sends this policy twice: on the response for the
// browser, and on the request so Next puts the same nonce on its own hydration scripts. Scripts run only with that
// nonce ('strict-dynamic' lets them load the app's chunks), so an injected <script> or inline handler does not.
// Every page already renders per request (cookies, the tenant), so nonces cost no static page.
// Styles keep 'unsafe-inline': React writes style attributes, and a style cannot run code.
// Everything the app loads is its own: fonts are self-hosted by next/font, no third-party scripts (CLAUDE.md).
// No upgrade-insecure-requests: it would break the plain-http laptop setup (http://localhost).

export function newNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

function policy(scripts: string): string {
  return [
    "default-src 'self'",
    `script-src ${scripts}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Nobody may frame the app: a login or a "delete company" button inside someone else's page is how
    // clickjacking works.
    "frame-ancestors 'none'",
  ].join("; ");
}

// 'unsafe-eval' in development only: React rebuilds server error stacks in the browser with eval.
export function pagePolicy(nonce: string, dev: boolean): string {
  return policy(`'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`);
}

// What the proxy does not see (api/, _next/, files by extension) is no page of ours: the same policy, and only the
// app's own script files, never an inline one.
export const NON_PAGE_POLICY = policy("'self'");
