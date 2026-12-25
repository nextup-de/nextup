// The background loops of this server (tickets, Jira, clock, notices, ...), all started from instrumentation.ts, all started
// here. The caller keeps what is its own: the conditions under which it runs at all, its interval, and what a failing round
// logs. Rounds are expected to catch their own errors; what still escapes one is logged here and the loop goes on.
//
// Not a "use server" module.

type Timer = ReturnType<typeof setInterval>;

export type Loop = {
  /** The name of its timer on globalThis: Next's dev server re-evaluates modules on every edit, and a loop runs once. */
  key: `__nextup${string}`;
  everyMs: number;
  round: () => unknown;
  /** The first round at once (the default), or only when the first interval is over. */
  firstRound?: "now" | "after-interval";
  /** False: a round may start while the one before is still at work, because the round guards itself more finely. Default true. */
  oneAtATime?: boolean;
  /** False: the loop alone does not keep the process alive. Default true. */
  keepsAlive?: boolean;
};

/** Start a loop: a first round, then one every `everyMs`. A second start of the same loop does nothing. */
export function startLoop({ key, everyMs, round, firstRound = "now", oneAtATime = true, keepsAlive = true }: Loop): void {
  const timers = globalThis as unknown as Record<string, Timer | undefined>;
  if (timers[key]) return;
  let busy = false;
  const tick = async (): Promise<void> => {
    if (busy && oneAtATime) return;
    busy = true;
    try {
      await round();
    } catch (e) {
      console.warn(`[loop] ${key}:`, e instanceof Error ? e.name : "error");
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), everyMs);
  timers[key] = timer;
  if (!keepsAlive) timer.unref?.();
  if (firstRound === "now") void tick();
}
