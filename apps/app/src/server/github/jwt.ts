// The short JWT a GitHub App signs to ask for an installation token (plan DEV, D6). RS256 with node:crypto, no package. The only
// input besides the key is the clock, in seconds, so the token is reproducible in a test.
import { createSign } from "node:crypto";

const b64url = (input: Buffer | string): string => Buffer.from(input).toString("base64url");

export function appJwt({ appId, privateKeyPem, now }: { appId: string; privateKeyPem: string; now: number }): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  // iat a minute back absorbs clock drift; GitHub allows at most ten minutes in all.
  const payload = b64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }));
  const signature = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(privateKeyPem);
  return `${header}.${payload}.${b64url(signature)}`;
}
