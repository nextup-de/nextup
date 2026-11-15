// A company's GitHub App settings (Integration.settings, system "github"; plan DEV, D4). Pure: the stored JSON or the console's form in, the
// settings or a list of what is wrong out. The private key is never part of the settings: it goes in sealed, write-only. Whether it is a
// usable RSA key is checked on the server (server/github/connect.ts, node:crypto); here only that it is a PEM private key.

export type GithubSettings = { appId: number; installationId: number };
export type GithubSettingsResult = { ok: true; settings: GithubSettings } | { ok: false; errors: string[] };

/** What the console sends. The key is the only secret: empty means "keep the one that is saved". */
export type GithubForm = { appId: string; installationId: string; privateKey: string };

const MAX_KEY = 10_000;
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const whole = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isSafeInteger(v) && v > 0 ? v : null;
  if (typeof v === "string" && /^\d{1,15}$/.test(v.trim())) { const n = Number(v.trim()); return Number.isSafeInteger(n) && n > 0 ? n : null; }
  return null;
};

/** Check a value that claims to be GithubSettings. Unknown fields are dropped. */
export function parseGithubSettings(raw: unknown): GithubSettingsResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, errors: ["The settings must be an object."] };
  const r = raw as Record<string, unknown>;
  const errors: string[] = [];
  const appId = whole(r.appId);
  if (appId === null) errors.push("appId must be the App's id, a whole number.");
  const installationId = whole(r.installationId);
  if (installationId === null) errors.push("installationId must be the installation's id, a whole number.");
  if (errors.length || appId === null || installationId === null) return { ok: false, errors };
  return { ok: true, settings: { appId, installationId } };
}

/** Read what a client sent. Anything of the wrong type becomes empty; the checks below have the final say. */
export function readGithubForm(raw: unknown): GithubForm {
  const r = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return { appId: str(r.appId, 20).trim(), installationId: str(r.installationId, 20).trim(), privateKey: str(r.privateKey, MAX_KEY).trim() };
}

/** A PEM private key by its frame. That it parses as a supported RSA key is the server's check. */
export const looksLikePrivateKey = (pem: string): boolean => /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pem) && /-----END [A-Z ]*PRIVATE KEY-----/.test(pem);

/** The form as settings, and the key when one was typed (`key: null` keeps the saved one). Errors name their field. */
export function settingsFromForm(f: GithubForm): { ok: true; settings: GithubSettings; key: string | null } | { ok: false; errors: string[] } {
  const parsed = parseGithubSettings({ appId: f.appId, installationId: f.installationId });
  const errors = parsed.ok ? [] : [...parsed.errors];
  if (f.privateKey && !looksLikePrivateKey(f.privateKey)) errors.push("privateKey must be the App's private key in PEM form (-----BEGIN … PRIVATE KEY-----).");
  if (errors.length || !parsed.ok) return { ok: false, errors };
  return { ok: true, settings: parsed.settings, key: f.privateKey || null };
}
