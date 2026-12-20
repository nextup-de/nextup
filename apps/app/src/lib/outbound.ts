// One request to an address a company gave us (a webhook receiver, an identity provider's metadata), that can only reach
// the public internet. Review of 18 Dec 2026, finding 7.
//
// The host is checked where it is resolved: the connection's own `lookup` refuses the request when any address the name
// resolves to is private, loopback, link-local or the cloud metadata service (features/security/private-address.ts), so a
// name that resolves to a public address for a check and to 169.254.169.254 for the request cannot get through. An IP
// address in the URL is checked before anything is sent. No redirect is followed.
//
// The one exception is the tests' fakes: http or https to 127.0.0.1 or localhost while VITEST is set (the same rule as
// features/identity/settings.ts allowedUrl).
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { isPrivateAddress, isPrivateHostLiteral } from "@/features/security/private-address";

export class OutboundRefused extends Error {
  constructor(host: string) {
    super(`${host} is not a public address`);
    this.name = "OutboundRefused";
  }
}

export type OutboundRequest = {
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
  /** Read at most this many bytes of the answer; more is an error. 0 = the body is not read at all. */
  maxBytes: number;
  /** Only for the tests of this file: what counts as the test environment. Default process.env. */
  env?: Record<string, string | undefined>;
};

export type OutboundAnswer = { status: number; headers: http.IncomingHttpHeaders; body: Buffer };

const TEST_HOSTS = new Set(["127.0.0.1", "localhost"]);

/** The tests' fakes on this machine, and nothing else. */
export function isTestLoopback(url: URL, env: Record<string, string | undefined> = process.env): boolean {
  return !!env.VITEST && TEST_HOSTS.has(url.hostname) && url.port !== "";
}

/** dns.lookup, refusing a name any of whose addresses is not public. Answers in the shape the caller asked for. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) return callback(new OutboundRefused(hostname), "", 0);
    if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Sends the request; throws OutboundRefused for a host that is not public, and any network error as it is. */
export function outboundRequest(raw: string, req: OutboundRequest): Promise<OutboundAnswer> {
  const url = new URL(raw);
  const test = isTestLoopback(url, req.env ?? process.env);
  if (!test) {
    if (url.protocol !== "https:") return Promise.reject(new Error("only https addresses are called"));
    // An address in the URL is never looked up: check it here. A name is checked by publicLookup.
    if (isPrivateHostLiteral(url.hostname)) return Promise.reject(new OutboundRefused(url.hostname));
  }
  const send = url.protocol === "https:" ? https.request : http.request;
  return new Promise<OutboundAnswer>((resolve, reject) => {
    const r = send(
      url,
      {
        method: req.method,
        headers: { ...(req.headers ?? {}), ...(req.body !== undefined ? { "content-length": String(Buffer.byteLength(req.body)) } : {}) },
        signal: AbortSignal.timeout(req.timeoutMs),
        ...(test ? {} : { lookup: publicLookup }),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (req.maxBytes === 0) {
          res.resume();
          resolve({ status, headers: res.headers, body: Buffer.alloc(0) });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > req.maxBytes) {
            res.destroy(new Error("the answer is larger than allowed"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
      },
    );
    r.on("error", reject);
    r.end(req.body);
  });
}
