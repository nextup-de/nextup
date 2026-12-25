// The body of an API request, read up to a limit. `request.json()` reads whatever is sent into memory first, so one
// caller could make the server hold a body of any size. Not a "use server" module: route glue.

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
  /** A message in the idea studio: the local demo sends its 40 turns of 4000 characters along, escaped at worst. */
  ideaTurn: 1024 * 1024,
  /** A question to the assistant, with 12 turns of 4000 characters and the idea's text. */
  assist: 512 * 1024,
  /** The pilot request form: about 5000 characters. */
  pilot: 64 * 1024,
  /** A SAML answer: 1,400,000 characters at most (server/identity/saml.ts), with room for escapes and line breaks. */
  saml: 2 * 1024 * 1024,
  /** User-test analytics on their way to PostHog: a batch is under 1 MB, one large picture of a page up to 7 MB. */
  relay: 8 * 1024 * 1024,
} as const;

export type JsonBody = { ok: true; value: unknown } | { ok: false; reason: "too-large" | "not-json" };

/** The body as it came, or null as soon as it is larger than `max` bytes; the rest is then never read. */
export async function readBytes(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  if (!request.body) return new Uint8Array();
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
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  return all;
}

/** `readBytes` as text. */
export async function readText(request: Request, max: number): Promise<string | null> {
  const bytes = await readBytes(request, max);
  return bytes && new TextDecoder().decode(bytes);
}

export async function readJson(request: Request, max: number): Promise<JsonBody> {
  try {
    const text = await readText(request, max);
    return text === null ? { ok: false, reason: "too-large" } : { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, reason: "not-json" };
  }
}
