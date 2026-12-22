// The body of an API request, read up to a limit. `request.json()` reads whatever is sent into memory first, so one
// token could make the server hold a body of any size. Not a "use server" module: route glue.

/** The largest body per kind of request. Each is well above what the parser behind it accepts. */
export const BODY_MAX = {
  /** One event: 16 KB of payload (features/integrations), with room for escapes and spaces. */
  event: 128 * 1024,
  /** API v1: a case of 200 + 8000 characters. */
  apiV1: 256 * 1024,
  /** One SCIM user or PATCH. */
  scim: 1024 * 1024,
  /** 100 documents of 20,000 characters (features/assist/documents), up to 4 bytes each. */
  documents: 8 * 1024 * 1024,
} as const;

export type JsonBody = { ok: true; value: unknown } | { ok: false; reason: "too-large" | "not-json" };

/** The body as text, or null as soon as it is larger than `max` bytes; the rest is then never read. */
async function textUpTo(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  if (!request.body) return "";
  // A chunked body declares no length, and a declared one may be wrong: count what arrives.
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function readJson(request: Request, max: number): Promise<JsonBody> {
  try {
    const text = await textUpTo(request, max);
    return text === null ? { ok: false, reason: "too-large" } : { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, reason: "not-json" };
  }
}
