import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLoop, type Loop } from "@/server/loop";

const KEY = "__nextupTestLoop";
const timers = globalThis as unknown as Record<string, ReturnType<typeof setInterval> | undefined>;
const start = (over: Partial<Loop> & Pick<Loop, "round">) => startLoop({ key: KEY, everyMs: 1000, ...over });

/** A round that stays at work until it is told to end. */
function slowRound() {
  const ends: (() => void)[] = [];
  const round = vi.fn(() => new Promise<void>((resolve) => ends.push(resolve)));
  return { round, endNext: () => ends.shift()?.() };
}

describe("startLoop", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    clearInterval(timers[KEY]);
    timers[KEY] = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("runs the first round at once and then one per interval", async () => {
    const round = vi.fn();
    start({ round });
    expect(round).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(round).toHaveBeenCalledTimes(3);
  });

  it("can wait one interval before the first round", async () => {
    const round = vi.fn();
    start({ round, firstRound: "after-interval" });
    await vi.advanceTimersByTimeAsync(999);
    expect(round).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(round).toHaveBeenCalledTimes(1);
  });

  it("starts a loop once, however often it is asked", async () => {
    const round = vi.fn();
    start({ round });
    start({ round });
    await vi.advanceTimersByTimeAsync(1000);
    expect(round).toHaveBeenCalledTimes(2);
  });

  it("skips a round while the one before is at work, and goes on after it", async () => {
    const { round, endNext } = slowRound();
    start({ round });
    await vi.advanceTimersByTimeAsync(3000);
    expect(round).toHaveBeenCalledTimes(1);
    endNext();
    await vi.advanceTimersByTimeAsync(1000);
    expect(round).toHaveBeenCalledTimes(2);
  });

  it("lets rounds overlap when the round guards itself", async () => {
    const { round } = slowRound();
    start({ round, oneAtATime: false });
    await vi.advanceTimersByTimeAsync(2000);
    expect(round).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["throws", () => { throw new TypeError("a@b.example"); }],
    ["rejects", () => Promise.reject(new TypeError("a@b.example"))],
  ])("goes on after a round that %s, and logs only the kind of error", async (_how, fails) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const round = vi.fn(fails);
    start({ round });
    await vi.advanceTimersByTimeAsync(1000);
    expect(round).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(`[loop] ${KEY}:`, "TypeError");
  });
});
