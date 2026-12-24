// What a raise may say about other cases (case.ts): what it looked like and what it follows, only for cases the person may open, and only a
// follow-up of their own no. Whatever else the client sent about them is dropped: the raise itself always goes through.
import { mayFollow } from "@/features/cases/links";
import type { EventPayload } from "@/features/cases/events";
import { knownCase, type CaseAppendDeps } from "./case-deps";
import type { AppendCtx, AppendHook } from "./shared";

const RELATED_MAX = 5;

type Proposal = NonNullable<EventPayload["proposal"]>;

async function knownRelated(c: AppendCtx, deps: CaseAppendDeps, related: unknown): Promise<string[]> {
  const keep: string[] = [];
  for (const id of Array.isArray(related) ? related.slice(0, RELATED_MAX) : []) {
    if (!keep.includes(id) && (await knownCase(c, deps, id))) keep.push(id);
  }
  return keep;
}

async function knownProposal(c: AppendCtx, deps: CaseAppendDeps, sent: Proposal): Promise<Proposal> {
  const proposal = { ...sent };
  if (!(proposal.sameAs && (await knownCase(c, deps, proposal.sameAs)))) delete proposal.sameAs;
  if (proposal.related !== undefined) proposal.related = await knownRelated(c, deps, proposal.related);
  return proposal;
}

export async function prepareRaise(c: AppendCtx, deps: CaseAppendDeps): Promise<AppendHook> {
  const payload = { ...c.payload };
  if (payload.proposal && typeof payload.proposal === "object") payload.proposal = await knownProposal(c, deps, payload.proposal);
  if (payload.follows !== undefined) {
    const old = await knownCase(c, deps, payload.follows);
    if (!(old && mayFollow(old, c.viewer.userId))) delete payload.follows;
  }
  return { ok: true, payload };
}
