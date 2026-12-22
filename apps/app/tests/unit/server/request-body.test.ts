import { describe, expect, it } from "vitest";
import { readJson } from "@/server/request-body";

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request("http://x/", { method: "POST", body, headers, duplex: "half" } as RequestInit);

/** A chunked body without a length: how many chunks were asked for is counted. */
function chunked(chunk: string, times: number) {
  const seen = { pulled: 0 };
  const stream = new ReadableStream<Uint8Array>({
    pull(c) {
      if (seen.pulled++ >= times) c.close();
      else c.enqueue(new TextEncoder().encode(chunk));
    },
  });
  return { request: post(stream), seen };
}

describe("readJson", () => {
  it("reads a body up to the limit, counted in bytes", async () => {
    expect(await readJson(post('{"a":"ü"}'), 10)).toEqual({ ok: true, value: { a: "ü" } });
    expect(await readJson(post('{"a":"ü"}'), 9)).toEqual({ ok: false, reason: "too-large" });
  });

  it("refuses a declared length over the limit", async () => {
    expect(await readJson(post("{}", { "content-length": "999" }), 100)).toEqual({ ok: false, reason: "too-large" });
  });

  it("stops reading a chunked body once it is over the limit", async () => {
    const { request, seen } = chunked("x".repeat(100), 1000);
    expect(await readJson(request, 250)).toEqual({ ok: false, reason: "too-large" });
    expect(seen.pulled).toBeLessThan(10);
  });

  it("says when the body is not JSON or missing", async () => {
    expect(await readJson(post("{nope"), 100)).toEqual({ ok: false, reason: "not-json" });
    expect(await readJson(new Request("http://x/", { method: "POST" }), 100)).toEqual({ ok: false, reason: "not-json" });
  });
});
