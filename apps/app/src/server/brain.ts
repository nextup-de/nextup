// The calls to the brain (services/brain, docs: services/brain/README.md). Inside the company's
// stack only: BRAIN_URL is a service name, never a public address, and the key is the stack's own.
// Unset, unreachable, slow or wrong - every failure is null, and the app answers as it did
// without it: the keyword proposal at publish, the offline coach in the studio.
// Not a "use server" module: server/actions/brain.ts and the idea turn route call it.
import { z } from "zod";
import type { AiGate } from "@/features/ai/gate";
import { DEFAULT_ANTHROPIC_MODEL, type AiSettings } from "@/features/ai/settings";
import { isAboveCeiling, redact } from "@/features/assist/redact";
import { maskAddressed } from "@/features/ai/names";
import { hasClosedAudience } from "@/features/cases/visibility";
import type { Level } from "@/features/assist/classify";
import type { Turn } from "@/features/assist/draft";
import type { Seed } from "@/features/company/types";
import type { Locale } from "@/i18n";
import { coachRequest, type CoachAnswer } from "@/features/ideas/brain-coach";
import { BrainReading, maskedReading, readRequest, readingFrom, type Reading } from "@/features/ideas/reading";
import { checkinRequest, roundSaid, type CheckinProposal } from "@/features/projects/brain";
import { BRAIN_MAX_KNOWN, brainRequest, fromBrain, type BrainItem, type BrainProposal } from "@/features/routing/brain";
import { findTenant, peopleOf } from "./tenant";
import { hasDatabase } from "@/lib/db/client";
import { companyBySlug } from "@/lib/db/companies";
import { brainTarget } from "@/server/ai/brain-health";
import { callBrain, type Counted } from "@/server/brain-transport";
import { seedFor } from "@/server/company-seed";
import { caseWithLog, raisedBefore, type IdeaCompany } from "@/server/ideas";

// On a CPU-only server the model takes tens of seconds; past this the person should not wait.
const DEFAULT_TIMEOUT_MS = 30_000;

// An old brain image sends no counts: they read as 0.
const TOKENS = z.number().int().min(0).default(0);

const RouteAnswer = z.object({
  route_id: z.string().max(40).nullable(), confidence: z.number().min(0).max(100), reason: z.string().max(1000),
  same_as: z.string().max(40).nullable(), related: z.string().max(40).nullable(),
  model: z.string().max(200), version: z.string().max(80), tokens_in: TOKENS, tokens_out: TOKENS,
});
const CheckinReply = z.object({
  next: z.enum(["round", "decide"]), open: z.array(z.string().max(200)).max(6), note: z.string().max(600),
  model: z.string().max(200), version: z.string().max(80), tokens_in: TOKENS, tokens_out: TOKENS,
});
const ReadReply = BrainReading.extend({ tokens_in: TOKENS, tokens_out: TOKENS });
const CoachReply = z.object({
  open_point: z.string().max(40), earlier_id: z.string().max(40).nullable(),
  answer: z.string().max(2000).default(""), note: z.string().max(2000), question: z.string().max(1000), why: z.string().max(1000), recommended: z.string().max(2000),
  model: z.string().max(200), version: z.string().max(80), tokens_in: TOKENS, tokens_out: TOKENS,
});

export function brainConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return brainTarget(env) !== null;
}

// The same rule as every other model call (docs/IDEAS.md, Privacy): only redacted text goes out -
// names become roles, secrets and personal data become masks, the company's own patterns apply -
// and text marked above the company's ceiling does not go out at all.
export type BrainPolicy = { patterns: readonly string[]; ceiling: Level };

/**
 * What a call reads besides the company itself. `idea`: the studio, where the answer goes straight back to the author; the turn loaded
 * it once, and only the cases the author may open go out. `raised`: routing at publish, the company's earlier cases, except those whose
 * raiser chose who sees them (private, or picked people): there nobody's right to open them was checked, so their titles go to no model.
 * `caseId`: one case with what was said on it. Nothing given: no case is read.
 */
type Reads = { idea?: IdeaCompany; raised?: boolean; caseId?: string };

// Every failure is null, this one too: without the company there is no request to make.
export async function companyFor(slug: string, policy: BrainPolicy, reads: Reads = {}) {
  try {
    return await loadCompany(slug, policy, reads);
  } catch (err) {
    console.error("[brain]", slug, "company not loaded", err instanceof Error ? err.name : "failed");
    return null;
  }
}

type EarlierCase = Pick<IdeaCompany["cases"][number], "id" | "title" | "status">;

/** The earlier cases of a request, the last raised first, page by page, each only when it is asked for. */
async function* earlierCases(slug: string, seed: Seed, reads: Reads): AsyncGenerator<readonly EarlierCase[]> {
  if (reads.idea) yield [...reads.idea.cases].sort((a, b) => b.raisedDay - a.raisedDay);
  else for await (const page of raisedBefore(slug, seed)) yield page.filter((c) => !hasClosedAudience(c));
}

// What every call sends along: the company's name, its routing map, its goals and, when asked for, what was raised
// before - newest cases first, then the known problems, as many as a request holds - with the redaction for that company. A goal
// or an earlier item marked above the ceiling stays home.
async function loadCompany(slug: string, policy: BrainPolicy, reads: Reads) {
  const tenant = await findTenant(slug);
  if (!tenant) return null;
  const seed = reads.idea?.seed ?? (await seedFor(slug));
  const people = [...seed.people.map((p) => ({ name: p.name, role: p.role })), ...(await peopleOf(tenant)).map((u) => ({ name: u.name, role: "a colleague" }))];
  // Directory names first ("Herr Thomas Becker" -> "Herr [role]"), then any surname after a form of address.
  const clean = (text: string) => {
    const r = redact(text, { people, patterns: policy.patterns });
    return { ...r, text: maskAddressed(r.text) };
  };
  const allowed = (text: string): string | null => {
    const r = clean(text);
    return isAboveCeiling(r, policy.ceiling) ? null : r.text;
  };
  const known: BrainItem[] = [];
  const add = (items: readonly BrainItem[]) => {
    for (const k of items) {
      if (known.length >= BRAIN_MAX_KNOWN) return;
      const title = allowed(k.title);
      if (title !== null) known.push({ id: k.id, title, status: k.status });
    }
  };
  if (reads.idea || reads.raised) {
    for await (const page of earlierCases(slug, seed, reads)) {
      add(page);
      if (known.length >= BRAIN_MAX_KNOWN) break;
    }
    add(seed.problems.map((p) => ({ id: p.id, title: p.title + " - " + p.sub, status: "known problem" })));
  }
  const goals = seed.goals.flatMap((g) => {
    const goal = allowed(g.goal);
    return goal === null ? [] : [{ ...g, goal }];
  });
  // Redacts, or null when anything is marked above the company's ceiling - then nothing is sent.
  const cleanAll = (texts: readonly string[]): string[] | null => {
    const r = texts.map(clean);
    return r.some((x) => isAboveCeiling(x, policy.ceiling)) ? null : r.map((x) => x.text);
  };
  return { tenant, seed, known, goals, cleanAll, one: reads.caseId === undefined ? null : await caseWithLog(slug, seed, reads.caseId) };
}

// What a call needs besides the gate: the company's API key (azure-openai, openai-compatible, anthropic) and,
// in tests, a fetch to inject.
export type BrainOptions = { key?: string | null; fetch?: typeof fetch };
export type BrainLlm =
  | { provider: "bedrock"; region: string; model: string }
  | { provider: "anthropic"; model: string; api_key: string }
  | { provider: "azure-openai"; base_url: string; model: string; api_key: string }
  | { base_url: string; model: string; api_key: string };

/**
 * The company's own provider for one request. Bedrock with a brainModel,
 * azure-openai, openai-compatible and anthropic (Claude through Anthropic's API) carry one; everything else uses the brain's stack model. `local` (the model
 * on this stack) never carries one, whatever else is saved: that is the point of the choice.
 * Null when the settings or the key are incomplete - then nothing is sent.
 */
export function llmFor(settings: AiSettings, key: string | null | undefined): BrainLlm | null | "none" {
  if (settings.choice === "local") return "none";
  if (settings.choice === "bedrock") {
    return settings.brainModel ? { provider: "bedrock", region: settings.region, model: settings.brainModel } : "none";
  }
  if (settings.choice !== "azure-openai" && settings.choice !== "openai-compatible" && settings.choice !== "anthropic") return "none";
  if (!key) return null;
  if (settings.choice === "anthropic") return { provider: "anthropic", model: settings.brainModel || settings.model || DEFAULT_ANTHROPIC_MODEL, api_key: key };
  if (settings.choice === "azure-openai") {
    const host = settings.endpoint?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const model = settings.brainModel || settings.deployment;
    if (!host || !settings.deployment || !model) return null;
    return { provider: "azure-openai", base_url: `https://${host}/openai/v1`, model, api_key: key };
  }
  if (!settings.endpoint || !settings.model) return null;
  return { base_url: settings.endpoint.replace(/\/+$/, ""), model: settings.brainModel || settings.model, api_key: key };
}

// Closed gate, or an incomplete endpoint: null, no request. Otherwise the body gets `llm` when the company has its own.
export function withLlm(gate: AiGate, opts: BrainOptions, body: object): object | null {
  if (!gate.on) return null;
  const llm = llmFor(gate.settings, opts.key);
  if (llm === null) return null;
  return llm === "none" ? body : { ...body, llm };
}

/** The most a purpose's answer can run to, in tokens, for the estimate that is reserved before the call: generous, since the cap is a ceiling on what is reserved. */
const MAX_OUT_TOKENS = { routing: 600, read: 1500, coach: 2500, plan: 1200, checkin: 1200 } as const;
type Purpose = keyof typeof MAX_OUT_TOKENS;

/** One call for the app's own purposes, counted against the company when there is a database (./brain-transport.ts). */
export function post<T extends Counted>(slug: string, purpose: Purpose, path: string, body: object, schema: z.ZodType<T>, signal: AbortSignal | undefined, opts: BrainOptions = {}): Promise<T | null> {
  return callBrain({
    tag: "[brain]", slug, purpose, path, body, schema, signal, fetch: opts.fetch,
    maxOutTokens: MAX_OUT_TOKENS[purpose],
    timeoutMs: Number(process.env.BRAIN_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
    account: async () => {
      if (!hasDatabase()) return "uncounted";
      const company = await companyBySlug(slug, { id: true }).catch(() => null);
      return company && { companyId: company.id };
    },
  });
}

// At publish: the routing row that owns the idea and whether it was raised before.
export async function askBrain(gate: AiGate, slug: string, idea: { title: string; body: string }, policy: BrainPolicy, opts: BrainOptions = {}): Promise<BrainProposal | null> {
  if (!gate.on || !brainConfigured()) return null;
  const co = await companyFor(slug, policy, { raised: true });
  const text = co?.cleanAll([idea.title, idea.body]);
  if (!co || !text) return null;
  const req = brainRequest(co.tenant.name, { title: text[0], body: text[1] }, co.seed.routes, co.seed.depts, co.known);
  const body = withLlm(gate, opts, req);
  if (!body) return null;
  const answer = await post(slug, "routing", "/v1/route", body, RouteAnswer, undefined, opts);
  return answer ? fromBrain(answer, req) : null;
}

// In the studio, on every message: the model's reading of the idea - what the raise page shows.
export async function askBrainRead(
  gate: AiGate, slug: string,
  input: { idea: { title: string; body: string }; affected: number; attachments: number; skip: readonly string[]; previous: Reading | null; company: IdeaCompany; locale: Locale },
  policy: BrainPolicy, signal?: AbortSignal, opts: BrainOptions = {},
): Promise<Reading | null> {
  if (!gate.on || !brainConfigured()) return null;
  const co = await companyFor(slug, policy, { idea: input.company });
  const text = co?.cleanAll([input.idea.title, input.idea.body, ...input.skip]);
  if (!co || !text) return null;
  const req = readRequest(co.tenant.name, { title: text[0], body: text[1] }, co.seed.routes, co.seed.depts, co.known, {
    goals: co.goals, affected: input.affected, attachments: input.attachments, spendLimitEur: co.seed.spend?.limitEur ?? null,
    skip: text.slice(2), previous: input.previous ? maskedReading(input.previous, co.cleanAll) : null, // above the ceiling: read without it
    locale: input.locale,
  });
  const body = withLlm(gate, opts, req);
  if (!body) return null;
  const answer = await post(slug, "read", "/v1/read", body, ReadReply, signal, opts);
  if (!answer) return null;
  const { tokens_in: _in, tokens_out: _out, ...reading } = answer;
  return readingFrom(reading, req);
}

// In the studio: one coach turn, working from the reading the page shows.
export async function askBrainCoach(
  gate: AiGate, slug: string, input: { idea: { title: string; body: string }; turns: readonly Turn[]; reading: Reading; company: IdeaCompany; locale: Locale },
  policy: BrainPolicy, signal?: AbortSignal, opts: BrainOptions = {},
): Promise<CoachAnswer | null> {
  if (!gate.on || !brainConfigured()) return null;
  const co = await companyFor(slug, policy, { idea: input.company });
  const text = co?.cleanAll([input.idea.title, input.idea.body, ...input.turns.map((t) => t.text)]);
  const reading = co ? maskedReading(input.reading, co.cleanAll) : null;
  if (!co || !text || !reading) return null;
  const turns = input.turns.map((t, i) => ({ role: t.role, text: text[i + 2] }));
  const req = coachRequest(co.tenant.name, { title: text[0], body: text[1] }, turns, reading, co.known, co.seed.routes, co.seed.depts, co.goals, input.locale);
  const body = withLlm(gate, opts, req);
  if (!body) return null;
  return post(slug, "coach", "/v1/coach", body, CoachReply, signal, opts);
}

// In a discussion: the draft of the check-in that ends the round under way. `weak`: the dials the
// app's analysis still finds weak, by name.
export async function askBrainCheckin(gate: AiGate, slug: string, caseId: string, weak: readonly string[], policy: BrainPolicy, opts: BrainOptions = {}): Promise<CheckinProposal | null> {
  if (!gate.on || !brainConfigured()) return null;
  const co = await companyFor(slug, policy, { caseId });
  const c = co?.one?.found;
  if (!co?.one || !c?.discussion) return null;
  const roleOf = (name: string) => co.seed.people.find((p) => p.name === name)?.role ?? null;
  const said = roundSaid(c, co.one.log, roleOf);
  const text = co.cleanAll([c.title, c.body, c.discussion.missing, ...said.map((s) => s.text)]);
  if (!text) return null;
  const clean = { ...c, title: text[0], body: text[1], discussion: { ...c.discussion, missing: text[2] } };
  const req = checkinRequest(co.tenant.name, clean, said.map((s, i) => ({ who: s.who, text: text[i + 3] })), weak);
  const body = withLlm(gate, opts, req);
  if (!body) return null;
  const answer = await post(slug, "checkin", "/v1/checkin", body, CheckinReply, undefined, opts);
  return answer ? { next: answer.next, open: answer.open, note: answer.note, version: answer.version } : null;
}
