// What an open tab does every few seconds: it loads the page anew when the server's mark is another one, when the session is gone, and when the
// check it makes every minute says that something beside the log changed (roles, settings, the day). A page nobody touched is never loaded.
import { describe, expect, it } from "vitest";
import { changePoll, FULL_CHECK_MS, POLL_MS } from "@/components/workspace/pollForChanges";

type Server = { mark: string; page: string } | "gone" | null;

function tab({ readsMore = false } = {}) {
  const seen = { asked: 0, askedAll: 0, refreshed: 0, now: 0 };
  type At = { server: Server; shown: { mark: string; page: string } | undefined; readsMore: boolean };
  const at: At = { server: { mark: "a", page: "p" }, shown: { mark: "a", page: "p" }, readsMore };
  const poll = changePoll({
    ask: async (all) => {
      seen.asked++;
      if (all) seen.askedAll++;
      return at.server === null || at.server === "gone" ? at.server : all ? at.server : { mark: at.server.mark };
    },
    shown: () => at.shown, readsMore: () => at.readsMore, refresh: () => { seen.refreshed++; }, now: () => seen.now,
  });
  const tick = async () => { seen.now += POLL_MS; await poll(); };
  const until = async (ms: number) => { while (seen.now < ms) await tick(); };
  return { seen, at, tick, until, poll };
}

describe("changePoll", () => {
  it("leaves the page alone for as long as nothing changed, and asks about everything once a minute", async () => {
    const { seen, until } = tab();
    await until(10 * FULL_CHECK_MS);
    expect(seen.refreshed).toBe(0);
    expect(seen.askedAll).toBeGreaterThanOrEqual(8);
    expect(seen.askedAll).toBeLessThanOrEqual(10);
  });

  it("refreshes on another mark, and is quiet again once the page came with it", async () => {
    const { seen, at, tick } = tab();
    at.server = { mark: "b", page: "p" };
    await tick();
    expect(seen.refreshed).toBe(1);
    at.shown = { mark: "b", page: "p" };
    await tick();
    expect(seen).toMatchObject({ asked: 2, refreshed: 1 });
  });

  it("shows a changed role, setting or day no later than the reload every minute did", async () => {
    const { seen, at, until } = tab();
    at.server = { mark: "a", page: "q" };
    await until(FULL_CHECK_MS + POLL_MS);
    expect(seen.refreshed).toBe(1);
  });

  it("refreshes on the next tick when the session is gone, so the page leads to the login", async () => {
    const { seen, at, tick } = tab();
    at.server = "gone";
    await tick();
    expect(seen.refreshed).toBe(1);
  });

  it("asks about everything again at once when a minute's check got no answer", async () => {
    const { seen, at, until, tick } = tab();
    at.server = null;
    await until(FULL_CHECK_MS + POLL_MS);
    expect(seen.refreshed).toBe(0);
    at.server = { mark: "a", page: "q" };
    await tick();
    expect(seen.refreshed).toBe(1);
  });

  it("still loads a page every minute that shows what neither stamp knows", async () => {
    const { seen, until } = tab({ readsMore: true });
    await until(FULL_CHECK_MS * 2);
    expect(seen.refreshed).toBe(1);
    await until(FULL_CHECK_MS * 2 + POLL_MS);
    expect(seen.refreshed).toBe(2);
  });

  it("refreshes on every tick when the server gave the page no mark", async () => {
    const { seen, at, poll } = tab();
    at.shown = undefined;
    await poll(); await poll();
    expect(seen).toMatchObject({ asked: 0, refreshed: 2 });
  });

  it("asks once at a time", async () => {
    let answer: (a: { mark: string }) => void = () => {};
    let asked = 0;
    const poll = changePoll({
      ask: () => { asked++; return new Promise<{ mark: string }>((r) => { answer = r; }); }, shown: () => ({ mark: "a", page: "p" }), readsMore: () => false, refresh: () => {}, now: () => 0,
    });
    const first = poll();
    await poll();
    expect(asked).toBe(1);
    answer({ mark: "a" });
    await first;
    void poll();
    expect(asked).toBe(2);
  });
});
