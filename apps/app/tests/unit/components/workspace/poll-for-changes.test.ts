// What an open tab does every few seconds: it loads the page anew when the server's mark is another one, when the
// session is gone, and every minute whatever the answer (roles, settings and dates are not in the mark).
import { describe, expect, it } from "vitest";
import { changePoll, FULL_REFRESH_MS, POLL_MS } from "@/components/workspace/pollForChanges";

function tab(answers: (string | "gone" | null)[], shown = "a") {
  const seen: { asked: number; refreshed: number; now: number; shown: string | undefined } = { asked: 0, refreshed: 0, now: 0, shown };
  const poll = changePoll({
    ask: async () => { seen.asked++; return answers.shift() ?? null; },
    shown: () => seen.shown, refresh: () => { seen.refreshed++; }, now: () => seen.now,
  });
  const tick = async () => { seen.now += POLL_MS; await poll(); };
  return { seen, tick, poll };
}

describe("changePoll", () => {
  it("leaves the page alone while the mark is the one it came with, or no answer comes", async () => {
    const { seen, tick } = tab(["a", null, "a"]);
    for (let i = 0; i < 3; i++) await tick();
    expect(seen).toMatchObject({ asked: 3, refreshed: 0 });
  });

  it("refreshes on another mark, and is quiet again once the page came with it", async () => {
    const { seen, tick } = tab(["b", "b"]);
    await tick();
    expect(seen.refreshed).toBe(1);
    seen.shown = "b";
    await tick();
    expect(seen).toMatchObject({ asked: 2, refreshed: 1 });
  });

  it("refreshes when the session is gone, so the page leads to the login", async () => {
    const { seen, tick } = tab(["gone"]);
    await tick();
    expect(seen.refreshed).toBe(1);
  });

  it("refreshes every minute though nothing changed", async () => {
    const { seen, tick } = tab(Array.from({ length: 30 }, () => "a"));
    while (seen.now < FULL_REFRESH_MS * 2) await tick();
    expect(seen.refreshed).toBe(1);
    while (seen.now < FULL_REFRESH_MS * 2 + POLL_MS) await tick();
    expect(seen.refreshed).toBe(2);
  });

  it("refreshes on every tick when the server gave the page no mark", async () => {
    const { seen, poll } = tab([]);
    seen.shown = undefined;
    await poll(); await poll();
    expect(seen).toMatchObject({ asked: 0, refreshed: 2 });
  });

  it("asks once at a time", async () => {
    let answer: (mark: string) => void = () => {};
    let asked = 0;
    const poll = changePoll({ ask: () => { asked++; return new Promise<string>((r) => { answer = r; }); }, shown: () => "a", refresh: () => {}, now: () => 0 });
    const first = poll();
    await poll();
    expect(asked).toBe(1);
    answer("a");
    await first;
    void poll();
    expect(asked).toBe(2);
  });
});
