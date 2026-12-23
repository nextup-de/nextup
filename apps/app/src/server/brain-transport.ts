// One counted call to the brain, for every client of it (server/brain.ts, server/agent/brain.ts): reserve the estimate, send, then settle,
// release or keep the reservation. What goes into the body - the gate, the redaction, the company's own model - is the client's.
//
// Every failure is null. No call without a reserved budget: the estimate is reserved first under the company's lock (server/agent/ledger.ts),
// and a call that would use the month's cap up is refused and sent nowhere. Afterwards the reservation is
//   - settled with what the brain reported, also when a failed or invalid answer carries counts,
//   - released when the brain refused before any model ran (a 4xx without counts): nothing was billed,
//   - kept as the month's cost when the usage is unknown (a timeout, a disconnect, a 5xx, an unreadable answer).
// Never logs a text. Not a "use server" module.
import type { z } from "zod";
import { dbLedger, type Estimate, type Ledger, type Reservation, type Unknown } from "@/server/agent/ledger";

/** What every answer of the brain carries: the model that ran and what it used. */
export type Counted = { model: string; tokens_in: number; tokens_out: number };

/** The brain's own model, when the request names none (a `local` choice, a mock or a demo company): what the estimate is priced as until the answer says which one it was. */
const STACK_MODEL = "brain-stack";

export type BrainCall<T extends Counted> = {
  /** Which client speaks, for the log line. */
  tag: "[brain]" | "[agent]";
  slug: string;
  purpose: string;
  path: string;
  body: object;
  schema: z.ZodType<T>;
  /** The most the answer can run to, in tokens: with the request's size, what the call reserves. */
  maxOutTokens: number;
  timeoutMs: number;
  /** The company the call is counted against. "uncounted": without a database nothing is counted, so nothing is reserved. null: no such company, no call. */
  account: () => Promise<{ companyId: string } | "uncounted" | null>;
  signal?: AbortSignal;
  fetch?: typeof fetch;
  ledger?: Ledger;
};

/** What a call may cost at most: the model the request names (the company's own) or the brain's, the request's size in tokens and the longest answer. */
function estimateOf(body: object, maxOutTokens: number): Estimate {
  const llm = (body as { llm?: { model?: unknown } }).llm;
  return {
    model: typeof llm?.model === "string" && llm.model !== "" ? llm.model : STACK_MODEL,
    tokensIn: Math.ceil(JSON.stringify(body).length / 3),
    tokensOut: maxOutTokens,
  };
}

/** The usage a failed or invalid answer may still carry: the counts the brain reported before it failed. */
function countsOf(raw: unknown): { model: string; tokensIn: number; tokensOut: number } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  const tokensIn = n(r.tokens_in);
  const tokensOut = n(r.tokens_out);
  return tokensIn === null || tokensOut === null ? null : { model: typeof r.model === "string" ? r.model.slice(0, 200) : "", tokensIn, tokensOut };
}

/** One reserved, counted call. Null for anything that is not a usable answer. */
export async function callBrain<T extends Counted>(a: BrainCall<T>): Promise<T | null> {
  const url = process.env.BRAIN_URL, key = process.env.BRAIN_API_KEY;
  if (!url || !key) return null;
  const failed = (...why: unknown[]) => console.error(a.tag, a.slug, a.path, ...why);
  const account = await a.account();
  if (!account) return null;
  let reservation: Reservation | null = null;
  if (account !== "uncounted") {
    reservation = await (a.ledger ?? dbLedger).reserve(account.companyId, a.purpose, estimateOf(a.body, a.maxOutTokens));
    if (!reservation) {
      failed("no budget left for this call");
      return null;
    }
  }
  const started = Date.now();
  const spent = () => Date.now() - started;
  const keep = (why: Unknown) => reservation?.keep(spent(), why).catch(() => undefined);
  /** An answer that cannot be used: its counts when it has some, else what `without` does. */
  const settleFailed = async (raw: unknown, without: () => Promise<void> | undefined) => {
    const counts = countsOf(raw);
    if (counts) await reservation?.settle({ ...counts, latencyMs: spent() }).catch(() => undefined);
    else await without();
  };
  const timeout = AbortSignal.timeout(a.timeoutMs);
  let res: Response;
  try {
    res = await (a.fetch ?? fetch)(url.replace(/\/$/, "") + a.path, {
      method: "POST",
      // The brain stops the model when this time is over (services/brain, deadline_of).
      headers: { "content-type": "application/json", "x-api-key": key, "x-timeout-ms": String(a.timeoutMs) },
      body: JSON.stringify(a.body),
      cache: "no-store",
      signal: a.signal ? AbortSignal.any([timeout, a.signal]) : timeout,
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    failed(err instanceof Error ? err.name : "failed");
    await keep(timedOut ? "timeout" : "disconnect");
    return null;
  }
  let raw: unknown = null;
  try {
    raw = await res.json();
  } catch {
    raw = null;
  }
  if (!res.ok) {
    failed("status", res.status);
    const refused = res.status >= 400 && res.status < 500;
    await settleFailed(raw, () => (refused ? reservation?.release().catch(() => undefined) : keep("server-error")));
    return null;
  }
  const answer = a.schema.safeParse(raw);
  if (!answer.success) {
    failed("unexpected answer");
    await settleFailed(raw, () => keep("unreadable"));
    return null;
  }
  await reservation?.settle({ model: answer.data.model, tokensIn: answer.data.tokens_in, tokensOut: answer.data.tokens_out, latencyMs: spent() }).catch((err: unknown) => {
    failed("usage not settled", err instanceof Error ? err.name : "failed");
  });
  return answer.data;
}
