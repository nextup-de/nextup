import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetMemo, memo, memoBySlug, memoMs, readsTable } from "@/lib/db/company-memo";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  forgetMemo();
});

describe("company memo", () => {
  it("is off without COMPANY_CACHE_MS, so a read after a write sees the write", async () => {
    let n = 0;
    expect(await memo("k", "a", async () => ++n)).toBe(1);
    expect(await memo("k", "a", async () => ++n)).toBe(2);
  });

  it("reads COMPANY_CACHE_MS as whole milliseconds only", () => {
    expect(memoMs({})).toBe(0);
    expect(memoMs({ COMPANY_CACHE_MS: "3000" })).toBe(3000);
    expect(memoMs({ COMPANY_CACHE_MS: "-1" })).toBe(0);
    expect(memoMs({ COMPANY_CACHE_MS: "2.5" })).toBe(0);
    expect(memoMs({ COMPANY_CACHE_MS: "soon" })).toBe(0);
  });

  it("keeps a read for the TTL, shares a concurrent load, then reads again", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "1000");
    vi.useFakeTimers();
    let n = 0;
    const load = async () => ++n;
    const [a, b] = await Promise.all([memo("k", "a", load), memo("k", "a", load)]);
    expect([a, b, n]).toEqual([1, 1, 1]);
    vi.advanceTimersByTime(999);
    expect(await memo("k", "a", load)).toBe(1);
    vi.advanceTimersByTime(2);
    expect(await memo("k", "a", load)).toBe(2);
  });

  it("keeps kinds and keys apart, and forgets all after a write", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "1000");
    let n = 0;
    const load = async () => ++n;
    expect(await memo("seats", "c1", load)).toBe(1);
    expect(await memo("seats", "c2", load)).toBe(2);
    expect(await memo("people", "c1", load)).toBe(3);
    expect(await memo("seats", "c1", load)).toBe(1);
    forgetMemo();
    expect(await memo("seats", "c1", load)).toBe(4);
  });

  it("does not keep a failed read", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "1000");
    await expect(memo("k", "a", async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect(await memo("k", "a", async () => "up")).toBe("up");
  });

  it("forgets one company's reads only, and those that have not said whose they are", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "1000");
    let n = 0;
    const load = async () => ++n;
    const reads = () => Promise.all([
      memo("seats", "c1", load), memo("seats", "c2", load),
      memoBySlug("seed", "one", async (isOf) => { isOf("c1"); return ++n; }),
      memoBySlug("seed", "two", async (isOf) => { isOf("c2"); return ++n; }),
      memoBySlug("tenant", "nobody", load),
    ]);
    const first = await reads();
    expect(await reads()).toEqual(first);
    forgetMemo("c1");
    const then = await reads();
    expect(then.map((v, i) => v === first[i])).toEqual([false, true, false, true, false]);
  });

  it("does not keep a read from a table whose writes would not forget it, nor what is built on it", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "1000");
    let n = 0;
    const inner = () => memo("inner", "c1", async () => { await Promise.resolve(); readsTable("Ticket"); return ++n; });
    const outer = () => memo("outer", "c1", inner);
    expect([await outer(), await outer(), await inner()]).toEqual([1, 2, 3]);
    const kept = () => memo("kept", "c1", async () => { readsTable("OrgRoleHolder"); return ++n; });
    expect([await kept(), await kept()]).toEqual([4, 4]);
  });
});
