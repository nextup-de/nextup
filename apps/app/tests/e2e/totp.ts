// The authenticator code a test types. Since the fix of 20 Dec 2026 (server/totp-check.ts) a code works once per
// person: the server stores the 30 s step it used and refuses that step and older ones. A suite that signs the same
// manager in twice within one step (enrolment, then a login; /admin, then the app) would be refused the second time,
// as a replay should be. So each code here comes from a step this secret has not used yet: the current one or the
// next (the server takes the one before, the current and the next), or, when both are used, the next once the clock
// has reached it. The steps used are kept in a file, so a retry in a new worker process knows them too.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { totpAt, totpStepOf } from "../../src/features/auth/totp";

const USED = path.join(tmpdir(), "nextup-e2e-totp-steps.json");
const STEP_MS = 30_000;

function usedSteps(): Record<string, number> {
  try {
    return JSON.parse(readFileSync(USED, "utf8")) as Record<string, number>;
  } catch {
    return {};
  }
}

/** A code for `secret` the server has not seen used. Waits up to one step when the current and next are spent. */
export async function freshTotp(secret: string): Promise<string> {
  for (;;) {
    const now = Date.now();
    const used = usedSteps();
    const step = Math.max(totpStepOf(now), (used[secret] ?? -Infinity) + 1);
    if (step <= totpStepOf(now) + 1) {
      writeFileSync(USED, JSON.stringify({ ...used, [secret]: step }));
      return totpAt(secret, step * STEP_MS);
    }
    await new Promise((r) => setTimeout(r, STEP_MS - (now % STEP_MS) + 50));
  }
}
