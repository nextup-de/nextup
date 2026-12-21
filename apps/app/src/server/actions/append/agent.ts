// The agent area's hook of the append action: the checks and the stamps of the agent
// events go here; server/actions/events.ts is closed.
import type { AppendCtx, AppendHook } from "./shared";

export async function prepareAgentAppend(c: AppendCtx): Promise<AppendHook> {
  return { ok: true, payload: c.payload };
}
