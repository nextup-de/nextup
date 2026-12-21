// Review of 18 Dec 2026, finding 7: a company's webhook receiver and its identity provider's metadata address were fetched
// whatever they pointed at - this host, the private network, the cloud metadata service. Now only public addresses are
// reached, checked after the name is resolved, and the form refuses a private address outright.
import dns from "node:dns";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { checkWebhook } from "@/features/api/webhook-form";
import { isPrivateAddress, isPrivateHostLiteral } from "@/features/security/private-address";
import { OutboundRefused, outboundRequest } from "@/lib/outbound";

describe("private addresses", () => {
  it.each([
    "127.0.0.1", "127.8.9.10", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fe80::1", "fd00:ec2::254", "fc00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe", "[::1]",
  ])("%s is refused", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("%s is public", (ip) => expect(isPrivateAddress(ip)).toBe(false));

  it("anything that is not an address counts as private", () => expect(isPrivateAddress("example.com")).toBe(true));

  it("refuses local names before any lookup, lets other names through to the lookup", () => {
    for (const h of ["localhost", "LOCALHOST.", "api.localhost", "printer.local", "metadata.google.internal", "169.254.169.254", "[::1]"]) expect(isPrivateHostLiteral(h)).toBe(true);
    for (const h of ["hooks.example.com", "8.8.8.8"]) expect(isPrivateHostLiteral(h)).toBe(false);
  });
});

describe("the webhook form", () => {
  it.each(["https://127.0.0.1/hook", "https://169.254.169.254/latest/meta-data/", "https://10.0.0.5/in", "https://localhost/in", "https://[::1]/in", "https://metadata.google.internal/"])(
    "refuses %s",
    (url) => expect(checkWebhook({ url, events: ["case.raised"] })).toEqual({ ok: false, error: "settingsWebhooks.errorUrl" }),
  );

  it("keeps a public https address", () => {
    expect(checkWebhook({ url: "https://hooks.example.com/in", events: ["case.raised"] }).ok).toBe(true);
  });
});

describe("an outbound request", () => {
  let server: http.Server;
  let port = 0;
  let hits = 0;
  beforeAll(async () => {
    server = http.createServer((_req, res) => {
      hits++;
      res.end("hello");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const outside = {}; // not the test environment: no exception for the fakes
  const get = (url: string, env: Record<string, string | undefined>) => outboundRequest(url, { method: "GET", timeoutMs: 2000, maxBytes: 100, env });

  it("never reaches loopback or the metadata service outside the tests, whatever the URL says", async () => {
    const before = hits;
    await expect(get(`https://127.0.0.1:${port}/`, outside)).rejects.toBeInstanceOf(OutboundRefused);
    await expect(get(`https://169.254.169.254/latest/meta-data/`, outside)).rejects.toBeInstanceOf(OutboundRefused);
    await expect(get(`https://[::ffff:127.0.0.1]:${port}/`, outside)).rejects.toBeInstanceOf(OutboundRefused);
    await expect(get(`http://127.0.0.1:${port}/`, outside)).rejects.toThrow("only https");
    expect(hits).toBe(before);
  });

  it("refuses a name once it resolves to a private address: checked where the connection resolves it", async () => {
    // A public-looking name whose DNS answer is the metadata service, or loopback (DNS rebinding works the same way).
    const before = hits;
    for (const answer of ["169.254.169.254", "127.0.0.1"]) {
      const spy = vi.spyOn(dns, "lookup").mockImplementation(((_h: string, _o: unknown, cb: (e: null, a: dns.LookupAddress[]) => void) => cb(null, [{ address: answer, family: 4 }])) as unknown as typeof dns.lookup);
      await expect(get(`https://hooks.example.com:${port}/`, outside)).rejects.toBeInstanceOf(OutboundRefused);
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    }
    expect(hits).toBe(before);
  });

  it("the tests' own fakes on this machine still answer while VITEST is set", async () => {
    const res = await get(`http://127.0.0.1:${port}/`, { VITEST: "true" });
    expect(res.status).toBe(200);
    expect(res.body.toString()).toBe("hello");
  });

  it("an answer larger than allowed is an error", async () => {
    await expect(outboundRequest(`http://127.0.0.1:${port}/`, { method: "GET", timeoutMs: 2000, maxBytes: 2, env: { VITEST: "true" } })).rejects.toThrow("larger than allowed");
  });
});
