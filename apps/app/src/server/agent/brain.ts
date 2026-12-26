// The project agent's calls to the brain: the daily run (/v1/agent), the planning run (/v1/plan with templates) and the
// reason hint (/v1/hint). Same rules as every brain call (server/brain.ts): only redacted text and roles go out, text above the company's ceiling
// means no call, the gate decides, and every failure is null - the callers' fallbacks answer. Three things are the agent's own:
//   - the app waits as long as the call's limit says (AGENT_TIMEOUT_MS, longer than the brain's own);
//   - usage is always counted (server/brain-transport.ts), under the agent's own purposes;
//   - the parsing is the contract's (features/agent/contract.ts).
// Never logs a text. `opts.fetch` injects the recorded brain in tests; `opts.company` and `opts.ledger` replace the company loader and the ledger.
// Not a "use server" module.
import type { AiGate } from "@/features/ai/gate";
import {
  AgentReply, HintReply, PlanV2Reply, type AgentRequest, type HintRequest, type PlanV2Request,
} from "@/features/agent/contract";
import { AGENT_TIMEOUT_MS, HINT_TIMEOUT_MS, PLAN_TIMEOUT_MS } from "@/features/agent/limits";
import { companyIdBySlug } from "@/lib/db/companies";
import { brainConfigured, companyFor, withLlm, type BrainOptions, type BrainPolicy } from "@/server/brain";
import { callBrain, type BrainCall, type Counted } from "@/server/brain-transport";
import type { Ledger } from "@/server/ai/ledger";
import { cut } from "@/lib/utils/text";

/** What the agent needs of the company: its name, the redaction, and for a planning run the case and the goals. */
export type AgentCompany = {
  name: string;
  /** The texts redacted in the same order, or null when any is above the company's ceiling. */
  cleanAll: (texts: readonly string[]) => string[] | null;
  caseOf?: (caseId: string) => { title: string; body: string } | null;
  goals?: readonly { goal: string }[];
};
export type AgentBrainOptions = BrainOptions & {
  company?: AgentCompany;
  ledger?: Ledger;
  /** The company's id, when the caller has it (the ledger writes by id); else looked up by slug. */
  companyId?: string;
};

const AGENT_PURPOSE = "agent";
const PLAN_PURPOSE = "agent-plan";
const HINT_PURPOSE = "hint";
/** The most a reply may use, in tokens: the estimate a call reserves. A call is reserved at its request's size plus this. */
const MAX_OUT_TOKENS = { [AGENT_PURPOSE]: 2000, [PLAN_PURPOSE]: 3000, [HINT_PURPOSE]: 300 } as const;

/** The company of one call. `caseId`: the case a planning run is about; without it no case is read. */
export async function companyOf(slug: string, policy: BrainPolicy, caseId?: string): Promise<AgentCompany | null> {
  const co = await companyFor(slug, policy, { caseId });
  if (!co) return null;
  return {
    name: co.tenant.name, cleanAll: co.cleanAll, goals: co.goals,
    caseOf: (id) => { const c = co.one?.found; return c?.id === id ? { title: c.title, body: c.body } : null; },
  };
}

type Visit = (text: string, max: number) => string;

/** Every free text of the request goes through `f`, in a fixed order; a role or a number or an id does not. */
function mapAgentTexts(req: AgentRequest, f: Visit): AgentRequest {
  const p = req.project;
  return {
    ...req,
    company: f(req.company, 120),
    project: {
      ...p,
      title: f(p.title, 300),
      goal: p.goal === null ? null : f(p.goal, 400),
      done_when: p.done_when === null ? null : f(p.done_when, 400),
      steps: p.steps.map((s) => ({
        ...s,
        title: f(s.title, 200),
        role: s.role === null ? null : f(s.role, 80),
        owner: s.owner === "no owner" ? s.owner : f(s.owner, 80),
        blocked_why: s.blocked_why === null ? null : f(s.blocked_why, 400),
      })),
    },
  };
}

/** The request with its texts redacted, or null when any text is marked above the company's ceiling. */
export function redactAgentRequest(req: AgentRequest, company: Pick<AgentCompany, "cleanAll">): AgentRequest | null {
  const texts: string[] = [];
  mapAgentTexts(req, (s) => { texts.push(s); return s; });
  const clean = company.cleanAll(texts);
  if (!clean) return null;
  let i = 0;
  return mapAgentTexts(req, (_s, max) => cut(clean[i++] ?? "", max));
}

type AgentCall<T extends Counted> = Pick<BrainCall<T>, "slug" | "path" | "body" | "schema" | "timeoutMs"> & { purpose: keyof typeof MAX_OUT_TOKENS; opts: AgentBrainOptions };

/** One call of the agent, always counted: by the company's id when the caller has it, else looked up by slug. */
function call<T extends Counted>({ opts, ...a }: AgentCall<T>): Promise<T | null> {
  return callBrain({
    ...a, tag: "[agent]", maxOutTokens: MAX_OUT_TOKENS[a.purpose], fetch: opts.fetch, ledger: opts.ledger,
    account: async () => {
      const companyId = opts.companyId || (await companyIdBySlug(a.slug));
      return companyId ? { companyId } : null;
    },
  });
}

/** The daily run: the brain's suggestions for one project. The request's texts are redacted here; the caller sends the reduced project as it is. */
export async function askBrainAgent(gate: AiGate, slug: string, request: AgentRequest, policy: BrainPolicy, opts: AgentBrainOptions = {}): Promise<AgentReply | null> {
  if (!gate.on || !brainConfigured()) return null;
  const company = opts.company ?? (await companyOf(slug, policy));
  if (!company) return null;
  const clean = redactAgentRequest({ ...request, company: company.name }, company);
  const body = clean && withLlm(gate, opts, clean);
  if (!body) return null;
  return call({ slug, purpose: AGENT_PURPOSE, path: "/v1/agent", body, schema: AgentReply, timeoutMs: AGENT_TIMEOUT_MS, opts });
}

/** The planning run on an accepted idea: the plan object (v2). `templates`: what the library offers, as the brain's request has it. */
export async function askBrainPlanV2(
  gate: AiGate, slug: string, caseId: string, templates: PlanV2Request["templates"], policy: BrainPolicy, opts: AgentBrainOptions = {},
): Promise<PlanV2Reply | null> {
  if (!gate.on || !brainConfigured()) return null;
  const company = opts.company ?? (await companyOf(slug, policy, caseId));
  const idea = company?.caseOf?.(caseId) ?? null;
  if (!company || !idea) return null;
  const goals = company.goals ?? [];
  const clean = company.cleanAll([company.name, idea.title, idea.body, ...goals.map((g) => g.goal)]);
  if (!clean) return null;
  const request: PlanV2Request = {
    company: cut(clean[0], 120) || "-",
    idea: { title: cut(clean[1].trim(), 300), body: cut(clean[2].trim(), 5000) },
    goals: goals.slice(0, 20).map((_g, i) => ({ name: cut(clean[3 + i], 200), kpi: "" })),
    templates,
  };
  const body = withLlm(gate, opts, request);
  if (!body) return null;
  return call({ slug, purpose: PLAN_PURPOSE, path: "/v1/plan", body, schema: PlanV2Reply, timeoutMs: PLAN_TIMEOUT_MS, opts });
}

/** The reason hint: is the reason clear, and if not, one thing to add. The category and the reason are the person's words: redacted like the rest. */
export async function askBrainHint(
  gate: AiGate, slug: string, input: Omit<HintRequest, "company" | "llm">, policy: BrainPolicy, opts: AgentBrainOptions = {},
): Promise<HintReply | null> {
  if (!gate.on || !brainConfigured()) return null;
  const company = opts.company ?? (await companyOf(slug, policy));
  const clean = company?.cleanAll([company.name, input.idea, input.category, input.reason]);
  if (!company || !clean) return null;
  const request: HintRequest = {
    company: cut(clean[0], 120) || "-", idea: cut(clean[1], 5000), category: cut(clean[2], 80), reason: cut(clean[3], 2000), locale: input.locale,
  };
  const body = withLlm(gate, opts, request);
  if (!body) return null;
  return call({ slug, purpose: HINT_PURPOSE, path: "/v1/hint", body, schema: HintReply, timeoutMs: HINT_TIMEOUT_MS, opts });
}
